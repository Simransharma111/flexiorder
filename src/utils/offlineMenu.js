
import {
  buildDishFormData,
  normalizeDish,
  normalizeDishResponse,
  normalizeMenuResponse,
} from "./menuData";

import {
  categoryId,
  categoryName,
  dishCategoryName,
  findCategoryByName,
  normalizeCategoryRecord,
} from "./menuCategories";

import {
  getRestaurantId,
  getRestaurantStorageKey,
  getUserId,
} from "./storageScope";

import {
  saveMenuImage,
  getMenuImage,
  deleteMenuImage,
} from "./menuImageStore";

const CACHE_KEY = "flexiorder_menu";
const QUEUE_KEY = "flexiorder_pending_menu_mutations";
const CATEGORY_CACHE_KEY = "flexiorder_menu_categories";

export const MENU_CHANGED_EVENT = "flexiorder:menu-changed";
export const SYNC_REQUEST_EVENT = "flexiorder:sync-requested";

const activeSyncs = new Map();

const currentActor = () => {
  try {
    const user = JSON.parse(localStorage.getItem("user") || "null");

    return {
      id: getUserId(user),
      role: String(user?.role || "").toLowerCase(),
    };
  } catch {
    return { id: "", role: "" };
  }
};

const operationId = (prefix) => (
  globalThis.crypto?.randomUUID?.() ||
  `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`
);

const keysFor = (restaurant) => ({
  cache: getRestaurantStorageKey(CACHE_KEY, restaurant),
  queue: getRestaurantStorageKey(QUEUE_KEY, restaurant),
  categories: getRestaurantStorageKey(CATEGORY_CACHE_KEY, restaurant),
});

const readJson = (key, fallback) => {
  try {
    const value = JSON.parse(localStorage.getItem(key) || "null");
    return value ?? fallback;
  } catch {
    return fallback;
  }
};

const notifyMenuChanged = (restaurant) => {
  if (typeof window === "undefined") return;

  window.dispatchEvent(
    new CustomEvent(MENU_CHANGED_EVENT, {
      detail: {
        restaurantId: getRestaurantId(restaurant),
      },
    })
  );
};

const writeState = (restaurant, dishes, queue) => {
  const keys = keysFor(restaurant);

  const cacheData = JSON.stringify({
    version: 1,
    updatedAt: new Date().toISOString(),
    dishes,
  });

  const queueData = JSON.stringify(queue);

  console.log("MENU STORAGE WRITE:", {
    cacheKB: (new Blob([cacheData]).size / 1024).toFixed(2),
    queueKB: (new Blob([queueData]).size / 1024).toFixed(2),
    dishCount: dishes.length,
    queueCount: queue.length,
    cacheKey: keys.cache,
    queueKey: keys.queue,
  });

  try {
    console.log("Writing menu cache...");
    localStorage.setItem(keys.cache, cacheData);

    console.log("Writing pending queue...");
    localStorage.setItem(keys.queue, queueData);

    console.log("Menu storage write successful.");
  } catch (error) {
    console.error("MENU STORAGE WRITE FAILED:", {
      name: error.name,
      message: error.message,
      cause: error.cause,
    });

    throw new Error(
      "This change could not be saved on this device. Free some storage and try again.",
      { cause: error }
    );
  }

  notifyMenuChanged(restaurant);
};
/* =====================================================
   IMAGE CLEANUP HELPERS
===================================================== */

const getQueuedImageIds = (queue = []) => (
  new Set(
    queue
      .map((operation) => operation.imageId)
      .filter(Boolean)
  )
);

const cleanupUnusedImage = async (
  imageId,
  queue = []
) => {
  if (!imageId) return;

  const stillUsed = getQueuedImageIds(queue).has(imageId);

  if (!stillUsed) {
    await deleteMenuImage(imageId).catch((error) => {
      console.warn("Could not clean up pending menu image:", error);
    });
  }
};

const cleanupOldQueueImages = async (
  oldQueue = [],
  newQueue = []
) => {
  const remainingIds = getQueuedImageIds(newQueue);
  const oldIds = getQueuedImageIds(oldQueue);

  for (const imageId of oldIds) {
    if (!remainingIds.has(imageId)) {
      await deleteMenuImage(imageId).catch((error) => {
        console.warn("Could not clean up pending menu image:", error);
      });
    }
  }
};

/* =====================================================
   READ MENU CACHE
===================================================== */

export const readMenuCache = (restaurant) => {
  const restaurantId = getRestaurantId(restaurant);

  if (!restaurantId) return [];

  const cached = readJson(
    keysFor(restaurantId).cache,
    null
  );

  const normalized = normalizeMenuResponse(cached);

  if (normalized) return normalized;

  const legacy = normalizeMenuResponse(
    readJson(`staff_menu_${restaurantId}`, null)
  );

  if (legacy) {
    try {
      writeState(
        restaurantId,
        legacy,
        readMenuQueue(restaurantId)
      );
    } catch {
      // A readable legacy cache remains useful if storage is full.
    }

    return legacy;
  }

  return [];
};

/* =====================================================
   READ MENU QUEUE
===================================================== */

export const readMenuQueue = (restaurant) => {
  const restaurantId = getRestaurantId(restaurant);

  if (!restaurantId) return [];

  const queue = readJson(
    keysFor(restaurantId).queue,
    []
  );

  return Array.isArray(queue) ? queue : [];
};

/* =====================================================
   CATEGORY CACHE
===================================================== */

export const readMenuCategoryCache = (restaurant) => {
  const restaurantId = getRestaurantId(restaurant);

  if (!restaurantId) return [];

  const cached = readJson(
    keysFor(restaurantId).categories,
    []
  );

  if (!Array.isArray(cached)) return [];

  return cached
    .map(normalizeCategoryRecord)
    .filter(Boolean);
};

export const writeMenuCategoryCache = (
  restaurant,
  categories = []
) => {
  const restaurantId = getRestaurantId(restaurant);

  if (!restaurantId) return [];

  const byName = new Map();

  categories
    .map(normalizeCategoryRecord)
    .filter(Boolean)
    .forEach((category) => {
      const key = categoryName(category).toLocaleLowerCase();

      if (key && !byName.has(key)) {
        byName.set(key, category);
      }
    });

  const normalized = [...byName.values()];

  localStorage.setItem(
    keysFor(restaurantId).categories,
    JSON.stringify(normalized)
  );

  return normalized;
};

const categoriesFromDishes = (dishes = []) =>
  dishes
    .map((dish) => {
      const id =
        categoryId(dish?.categoryId) ||
        categoryId(dish?.category);

      const name = dishCategoryName(dish);

      return id && name
        ? { _id: id, name }
        : null;
    })
    .filter(Boolean);

const mergeCategoryCache = (restaurant, categories = []) =>
  writeMenuCategoryCache(restaurant, [
    ...categories,
    ...readMenuCategoryCache(restaurant),
  ]);

/* =====================================================
   DISH HELPERS
===================================================== */

const dishKey = (dish) => String(
  dish?._id ||
  dish?.id ||
  dish?.clientDishId ||
  ""
);

const upsertDish = (
  dishes,
  dish,
  replacingId = null
) => {
  const normalized = normalizeDish(dish);

  if (!normalized) return dishes;

  const key = replacingId || dishKey(normalized);

  const withoutTarget = dishes.filter((item) => {
    const itemKey = dishKey(item);

    return (
      itemKey !== key &&
      itemKey !== dishKey(normalized) &&
      (
        !normalized.clientDishId ||
        item.clientDishId !== normalized.clientDishId
      )
    );
  });

  return [normalized, ...withoutTarget];
};

/* =====================================================
   APPLY PENDING OPERATIONS
===================================================== */

const applyPendingOperations = (
  serverDishes,
  cachedDishes,
  queue
) => {
  let next = [...serverDishes];

  queue.forEach((operation) => {
    if (operation.type === "create") {
      const local = cachedDishes.find(
        (dish) => dishKey(dish) === operation.dishId
      ) || {
        ...operation.fields,
        _id: operation.dishId,
        clientDishId: operation.dishId,
      };

      next = upsertDish(next, {
        ...local,
        pendingSync: true,
        syncError: operation.lastError || null,
      });
    } else if (operation.type === "update") {
      const hasServerDish = next.some(
        (dish) => dishKey(dish) === operation.dishId
      );

      next = next.map((dish) =>
        dishKey(dish) === operation.dishId
          ? {
              ...dish,
              ...operation.fields,
              pendingSync: true,
              syncError: operation.lastError || null,
            }
          : dish
      );

      if (!hasServerDish) {
        const cached = cachedDishes.find(
          (dish) => dishKey(dish) === operation.dishId
        );

        if (cached) {
          next = upsertDish(next, {
            ...cached,
            ...operation.fields,
            pendingSync: true,
            syncError: operation.lastError || null,
          });
        }
      }
    } else if (operation.type === "delete") {
      next = next.filter(
        (dish) => dishKey(dish) !== operation.dishId
      );
    }
  });

  return next;
};

/* =====================================================
   RECONCILE SERVER MENU
===================================================== */

export const reconcileMenuFromServer = (
  restaurant,
  payload
) => {
  const incoming = normalizeMenuResponse(payload);

  if (!incoming) {
    throw new Error("The menu response was not valid.");
  }

  const cached = readMenuCache(restaurant);
  const queue = readMenuQueue(restaurant);

  const next = applyPendingOperations(
    incoming,
    cached,
    queue
  );

  mergeCategoryCache(
    restaurant,
    categoriesFromDishes(incoming)
  );

  writeState(restaurant, next, queue);

  return next;
};

/* =====================================================
   CREATE DISH
===================================================== */

export const enqueueMenuCreate = async (
  restaurant,
  fields,
  image = null
) => {
  const restaurantId = getRestaurantId(restaurant);

  if (!restaurantId) {
    throw new Error(
      "Restaurant details are not ready yet. Try again in a moment."
    );
  }

  const clientMutationId = operationId("menu-create");
  const clientDishId = `local-${operationId("dish")}`;

  const imageId = image
    ? operationId("menu-image")
    : null;

  if (imageId) {
    await saveMenuImage(imageId, image);
  }

  const now = new Date().toISOString();
  const actor = currentActor();

  const operation = {
    id: clientMutationId,
    clientMutationId,
    restaurantId,
    actorId: actor.id,
    actorRole: actor.role,
    type: "create",
    dishId: clientDishId,
    fields,
    imageId,
    createdAt: now,
    updatedAt: now,
    attemptCount: 0,
    nextAttemptAt: null,
    status: "pending",
    lastError: null,
  };

  const dish = normalizeDish({
    ...fields,
    _id: clientDishId,
    clientDishId,
    image: null,
    pendingSync: true,
    createdAt: now,
    updatedAt: now,
  });

  try {
    writeState(
      restaurantId,
      upsertDish(
        readMenuCache(restaurantId),
        dish
      ),
      [
        ...readMenuQueue(restaurantId),
        operation,
      ]
    );
  } catch (error) {
    if (imageId) {
      await deleteMenuImage(imageId).catch(() => {});
    }

    throw error;
  }

  return dish;
};

/* =====================================================
   UPDATE DISH
===================================================== */

export const enqueueMenuUpdate = async (
  restaurant,
  dishId,
  fields,
  image = null
) => {
  const restaurantId = getRestaurantId(restaurant);

  const dishes = readMenuCache(restaurantId);
  const queue = readMenuQueue(restaurantId);

  const existingDish = dishes.find(
    (dish) => dishKey(dish) === String(dishId)
  );

  if (!existingDish) {
    throw new Error(
      "This dish is no longer available. Refresh the menu and try again."
    );
  }

  const now = new Date().toISOString();
  const targetId = String(dishId);

  const createIndex = queue.findIndex(
    (item) =>
      item.type === "create" &&
      item.dishId === targetId
  );

  const updateIndex = queue.findIndex(
    (item) =>
      item.type === "update" &&
      item.dishId === targetId
  );

  const previousOperation =
    createIndex >= 0
      ? queue[createIndex]
      : updateIndex >= 0
        ? queue[updateIndex]
        : null;

  const oldImageId = previousOperation?.imageId || null;

  const imageId = image
    ? operationId("menu-image")
    : oldImageId;

  if (image && imageId) {
    await saveMenuImage(imageId, image);
  }

  let nextQueue;

  if (createIndex >= 0) {
    nextQueue = [...queue];

    nextQueue[createIndex] = {
      ...previousOperation,
      fields: {
        ...previousOperation.fields,
        ...fields,
      },
      imageId,
      image: image
        ? null
        : previousOperation.image || null,
      updatedAt: now,
      status: "pending",
      lastError: null,
    };
  } else {
    const operation = {
      id: updateIndex >= 0
        ? queue[updateIndex].id
        : operationId("menu-update"),

      clientMutationId: updateIndex >= 0
        ? queue[updateIndex].clientMutationId
        : operationId("menu-update-op"),

      restaurantId,
      actorId: currentActor().id,
      actorRole: currentActor().role,
      type: "update",
      dishId: targetId,

      fields: updateIndex >= 0
        ? {
            ...queue[updateIndex].fields,
            ...fields,
          }
        : fields,

      imageId,

      image: image
        ? null
        : previousOperation?.image || null,

      previousDish: updateIndex >= 0
        ? queue[updateIndex].previousDish
        : existingDish,

      createdAt: updateIndex >= 0
        ? queue[updateIndex].createdAt
        : now,

      updatedAt: now,
      attemptCount: 0,
      nextAttemptAt: null,
      status: "pending",
      lastError: null,
    };

    nextQueue = updateIndex >= 0
      ? queue.map((item, index) =>
          index === updateIndex
            ? operation
            : item
        )
      : [...queue, operation];
  }

  const nextDish = {
    ...existingDish,
    ...fields,
    pendingSync: true,
    syncError: null,
    updatedAt: now,
  };

  try {
    writeState(
      restaurantId,
      upsertDish(
        dishes,
        nextDish,
        targetId
      ),
      nextQueue
    );
  } catch (error) {
    if (image && imageId) {
      await deleteMenuImage(imageId).catch(() => {});
    }

    throw error;
  }

  // Do not delete the old image while a sync may still be using it.
  // The sync completion process cleans up unreferenced images.

  if (!activeSyncs.has(restaurantId)) {
    await cleanupUnusedImage(oldImageId, nextQueue);
  }

  return nextDish;
};

/* =====================================================
   DELETE DISH
===================================================== */

export const enqueueMenuDelete = (
  restaurant,
  dishId
) => {
  const restaurantId = getRestaurantId(restaurant);

  const dishes = readMenuCache(restaurantId);
  const queue = readMenuQueue(restaurantId);

  const targetId = String(dishId);

  const previousDish = dishes.find(
    (dish) => dishKey(dish) === targetId
  );

  if (!previousDish) return;

  const pendingCreate = queue.find(
    (item) =>
      item.type === "create" &&
      item.dishId === targetId
  );

  const removedOperations = queue.filter(
    (item) => item.dishId === targetId
  );

  let nextQueue = queue.filter(
    (item) => item.dishId !== targetId
  );

  if (!pendingCreate) {
    const now = new Date().toISOString();
    const clientMutationId = operationId("menu-delete");

    nextQueue.push({
      id: clientMutationId,
      clientMutationId,
      restaurantId,
      actorId: currentActor().id,
      actorRole: currentActor().role,
      type: "delete",
      dishId: targetId,
      previousDish,
      createdAt: now,
      updatedAt: now,
      attemptCount: 0,
      nextAttemptAt: null,
      status: "pending",
      lastError: null,
    });
  }

  writeState(
    restaurantId,
    dishes.filter(
      (dish) => dishKey(dish) !== targetId
    ),
    nextQueue
  );

  if (!activeSyncs.has(restaurantId)) {
    removedOperations.forEach((operation) => {
      cleanupUnusedImage(
        operation.imageId,
        nextQueue
      );
    });
  }
};

/* =====================================================
   ERROR HELPERS
===================================================== */

const errorMessage = (error, operation) => {
  const message =
    error?.response?.data?.message ||
    error?.message ||
    "Could not sync this menu change.";

  if (/invalid category/i.test(message)) {
    return `Couldn’t sync ${
      operation?.fields?.name || "this dish"
    }. Its category is no longer available; open the dish and choose the category again.`;
  }

  return message;
};

const isRetryable = (error) => {
  if (error?.nonRetryable) return false;

  const status = Number(
    error?.response?.status || 0
  );

  return (
    !error?.response ||
    status >= 500 ||
    [408, 429].includes(status)
  );
};

/* =====================================================
   CATEGORY REPAIR
===================================================== */

const fetchCanonicalCategories = async (
  api,
  restaurant
) => {
  const response = await api.get(
    `/menu/categories/${restaurant}`
  );

  const categories = Array.isArray(response.data)
    ? response.data
    : Array.isArray(response.data?.categories)
      ? response.data.categories
      : [];

  return writeMenuCategoryCache(
    restaurant,
    categories
  );
};

const repairQueuedCategory = async (
  api,
  restaurant,
  operation
) => {
  if (!["create", "update"].includes(operation.type)) {
    return operation;
  }

  const fields = operation.fields || {};

  const existingId =
    categoryId(fields.categoryId) ||
    categoryId(fields.category);

  const name =
    categoryName(fields.categoryName) ||
    categoryName(fields.category);

  if (!existingId && !name) return operation;

  const categories = await fetchCanonicalCategories(
    api,
    restaurant
  );

  let match = existingId
    ? categories.find(
        (category) => categoryId(category) === existingId
      )
    : null;

  if (!match && name) {
    match = findCategoryByName(categories, name);
  }

  if (!match) {
    const error = new Error(
      `Invalid category. “${name || existingId}” is not an active category; open the dish and choose the category again.`
    );

    error.nonRetryable = true;

    throw error;
  }

  const repaired = {
    ...operation,
    fields: {
      ...fields,
      category: match,
      categoryId: categoryId(match),
      categoryName: categoryName(match),
    },
  };

  const queue = readMenuQueue(restaurant);

  if (
    queue.some(
      (item) => item.id === operation.id
    )
  ) {
    writeState(
      restaurant,
      readMenuCache(restaurant),
      queue.map((item) =>
        item.id === operation.id
          ? repaired
          : item
      )
    );
  }

  return repaired;
};

/* =====================================================
   RECORD SYNC FAILURE
===================================================== */

const recordFailure = (
  restaurant,
  snapshot,
  error
) => {
  const queue = readMenuQueue(restaurant);

  const current = queue.find(
    (item) => item.id === snapshot.id
  );

  if (!current) return;

  const attemptCount =
    Number(current.attemptCount || 0) + 1;

  const retryable = isRetryable(error);

  const status =
    retryable && attemptCount < 8
      ? "pending"
      : "attention";

  const delay = Math.min(
    60000,
    1000 * (2 ** Math.min(attemptCount, 6))
  );

  const failed = {
    ...current,
    attemptCount,
    lastAttemptAt: new Date().toISOString(),
    nextAttemptAt:
      status === "pending"
        ? new Date(Date.now() + delay).toISOString()
        : null,
    status,
    lastError: errorMessage(error, current),
    ambiguousOutcome: retryable,
  };

  let dishes = readMenuCache(restaurant).map(
    (dish) =>
      dishKey(dish) === current.dishId
        ? {
            ...dish,
            pendingSync: true,
            syncError: failed.lastError,
          }
        : dish
  );

  if (
    current.type === "delete" &&
    status === "attention" &&
    current.previousDish
  ) {
    dishes = upsertDish(dishes, {
      ...current.previousDish,
      pendingSync: true,
      syncError: failed.lastError,
    });
  }

  writeState(
    restaurant,
    dishes,
    queue.map((item) =>
      item.id === current.id
        ? failed
        : item
    )
  );
};

/* =====================================================
   COMPLETE SUCCESSFUL OPERATION
===================================================== */

const completeOperation = async (
  restaurant,
  snapshot,
  serverDish = null
) => {
  let queue = readMenuQueue(restaurant);

  const current = queue.find(
    (item) => item.id === snapshot.id
  );

  let dishes = readMenuCache(restaurant);

  if (
    snapshot.type === "create" &&
    serverDish?._id
  ) {
    if (!current) {
      // The local dish was deleted while its create was syncing.
      const now = new Date().toISOString();
      const deleteId = operationId("menu-delete");

      queue.push({
        id: deleteId,
        clientMutationId: deleteId,
        restaurantId: getRestaurantId(restaurant),
        actorId: currentActor().id,
        actorRole: currentActor().role,
        type: "delete",
        dishId: serverDish._id,
        previousDish: serverDish,
        createdAt: now,
        updatedAt: now,
        attemptCount: 0,
        nextAttemptAt: null,
        status: "pending",
        lastError: null,
      });

      dishes = dishes.filter(
        (dish) => dishKey(dish) !== snapshot.dishId
      );
    } else if (
      current.updatedAt !== snapshot.updatedAt
    ) {
      // The dish was edited while its create was syncing.
      // The create has succeeded, so only a newer image needs uploading.
      const imageChanged =
        current.imageId !== snapshot.imageId;

      const legacyImageChanged =
        current.image !== snapshot.image;

      queue = queue.map((item) =>
        item.id === current.id
          ? {
              ...current,
              type: "update",
              dishId: serverDish._id,
              previousDish: serverDish,
              imageId: imageChanged
                ? current.imageId
                : null,
              image: legacyImageChanged
                ? current.image
                : null,
              updatedAt: new Date().toISOString(),
              attemptCount: 0,
              nextAttemptAt: null,
              status: "pending",
              lastError: null,
            }
          : item
      );

      dishes = upsertDish(
        dishes,
        {
          ...serverDish,
          ...current.fields,
          clientDishId: snapshot.dishId,
          pendingSync: true,
        },
        snapshot.dishId
      );
    } else {
      queue = queue.filter(
        (item) => item.id !== current.id
      );

      dishes = upsertDish(
        dishes,
        {
          ...serverDish,
          clientDishId: snapshot.dishId,
          pendingSync: false,
          syncError: null,
        },
        snapshot.dishId
      );
    }
  } else if (
    current &&
    current.updatedAt === snapshot.updatedAt
  ) {
    queue = queue.filter(
      (item) => item.id !== current.id
    );

    if (
      snapshot.type === "update" &&
      serverDish
    ) {
      dishes = upsertDish(
        dishes,
        {
          ...serverDish,
          pendingSync: false,
          syncError: null,
        },
        snapshot.dishId
      );
    } else if (snapshot.type === "delete") {
      dishes = dishes.filter(
        (dish) => dishKey(dish) !== snapshot.dishId
      );
    }
  } else if (
    current &&
    snapshot.type === "update" &&
    current.updatedAt !== snapshot.updatedAt
  ) {
    // A newer edit was saved while this update was syncing.
    // Avoid uploading the same image again if this upload already succeeded.
    const imageChanged =
      current.imageId !== snapshot.imageId;

    const legacyImageChanged =
      current.image !== snapshot.image;

    queue = queue.map((item) =>
      item.id === current.id
        ? {
            ...current,
            imageId: imageChanged
              ? current.imageId
              : null,
            image: legacyImageChanged
              ? current.image
              : null,
            previousDish: serverDish || current.previousDish,
            attemptCount: 0,
            nextAttemptAt: null,
            status: "pending",
            lastError: null,
          }
        : item
    );

    if (serverDish) {
      dishes = upsertDish(
        dishes,
        {
          ...serverDish,
          ...current.fields,
          pendingSync: true,
        },
        snapshot.dishId
      );
    }
  }

  // Save the queue/cache changes before deleting the stored image.
  writeState(restaurant, dishes, queue);

  // Delete the uploaded image only if no remaining operation needs it.
  await cleanupUnusedImage(
    snapshot.imageId,
    queue
  );
};

/* =====================================================
   REPLAY QUEUED OPERATION
===================================================== */

const replayOperation = async (
  api,
  operation
) => {
  // New operations use IndexedDB imageId.
  // Older operations may still contain operation.image (Base64 data).
  const storedImage = operation.imageId
    ? await getMenuImage(operation.imageId)
    : null;

  const image =
    storedImage ||
    operation.image ||
    null;

  if (operation.type === "create") {
    const response = await api.post(
      "/menu/dish",
      buildDishFormData(operation.fields, {
        image,
        clientMutationId: operation.clientMutationId,
        clientDishId: operation.dishId,
        restaurant: operation.restaurantId,
      })
    );

    const dish = normalizeDishResponse(response.data);

    if (!dish?._id) {
      throw new Error(
        "The server did not confirm the new dish."
      );
    }

    return dish;
  }

  if (operation.type === "update") {
    const response = await api.put(
      `/menu/dish/${operation.dishId}`,
      buildDishFormData(operation.fields, {
        image,
        clientMutationId: operation.clientMutationId,
        restaurant: operation.restaurantId,
      })
    );

    return (
      normalizeDishResponse(response.data) ||
      {
        ...operation.previousDish,
        ...operation.fields,
        _id: operation.dishId,
      }
    );
  }

  try {
    await api.delete(
      `/menu/dish/${operation.dishId}`,
      {
        data: {
          clientMutationId: operation.clientMutationId,
        },
      }
    );
  } catch (error) {
    if (error?.response?.status !== 404) {
      throw error;
    }
  }

  return null;
};

/* =====================================================
   RUN MENU SYNC
===================================================== */

const runMenuSync = async (
  api,
  restaurant,
  { force = false } = {}
) => {
  const restaurantId = getRestaurantId(restaurant);

  if (!restaurantId) {
    return {
      synced: 0,
      pending: 0,
      attention: 0,
    };
  }

  let synced = 0;

  const actor = currentActor();

  const canReplay = (operation) =>
    !operation.actorId ||
    operation.actorId === actor.id ||
    ["owner", "superadmin"].includes(actor.role);

  const initialQueue = readMenuQueue(restaurantId);

  const snapshot = initialQueue.filter(
    (operation) => (
      canReplay(operation) &&
      operation.status !== "attention" &&
      (
        force ||
        !operation.nextAttemptAt ||
        new Date(operation.nextAttemptAt).getTime() <= Date.now()
      )
    )
  );

  for (const operation of snapshot) {
    try {
      const repairedOperation = await repairQueuedCategory(
        api,
        restaurantId,
        operation
      );

      const serverDish = await replayOperation(
        api,
        repairedOperation
      );

      await completeOperation(
        restaurantId,
        repairedOperation,
        serverDish
      );

      synced += 1;
    } catch (error) {
      recordFailure(
        restaurantId,
        operation,
        error
      );
    }
  }

  const remaining = readMenuQueue(restaurantId);

  // Clean up old image files that are no longer referenced by the queue.
  // This happens after all operations in this sync pass have finished.
  await cleanupOldQueueImages(
    initialQueue,
    remaining
  );

  return {
    synced,
    pending: remaining.filter(
      (item) => item.status !== "attention"
    ).length,
    attention: remaining.filter(
      (item) => item.status === "attention"
    ).length,
  };
};

/* =====================================================
   PUBLIC SYNC FUNCTION
===================================================== */

export const syncPendingMenu = (
  api,
  restaurant,
  options = {}
) => {
  const restaurantId = getRestaurantId(restaurant);

  if (!restaurantId) {
    return Promise.resolve({
      synced: 0,
      pending: 0,
      attention: 0,
    });
  }

  if (activeSyncs.has(restaurantId)) {
    return activeSyncs.get(restaurantId);
  }

  const promise = runMenuSync(
    api,
    restaurantId,
    options
  ).finally(() => {
    activeSyncs.delete(restaurantId);
  });

  activeSyncs.set(restaurantId, promise);

  return promise;
};

/* =====================================================
   RETRY FAILED MUTATIONS
===================================================== */

export const retryMenuMutations = (restaurant) => {
  const queue = readMenuQueue(restaurant).map(
    (item) => ({
      ...item,
      status: "pending",
      attemptCount: 0,
      nextAttemptAt: null,
      lastError: null,
    })
  );

  writeState(
    restaurant,
    readMenuCache(restaurant).map(
      (dish) => ({
        ...dish,
        syncError: null,
      })
    ),
    queue
  );

  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new Event(SYNC_REQUEST_EVENT)
    );
  }
};

/* =====================================================
   SYNC SUMMARY
===================================================== */

export const getMenuSyncSummary = (restaurant) => {
  const queue = readMenuQueue(restaurant);

  return {
    pending: queue.filter(
      (item) => item.status !== "attention"
    ).length,

    attention: queue.filter(
      (item) => item.status === "attention"
    ).length,
  };
};

/* =====================================================
   REQUEST BACKGROUND SYNC
===================================================== */

export const requestBackgroundSync = () => {
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new Event(SYNC_REQUEST_EVENT)
    );
  }
};
