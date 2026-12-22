
const DB_NAME = "flexiorder_menu_images";
const STORE_NAME = "pending_images";
const DB_VERSION = 1;

let dbPromise = null;

const openDatabase = () => {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (!globalThis.indexedDB) {
      reject(new Error("This browser does not support offline image storage."));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;

      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => {
      dbPromise = null;
      reject(request.error || new Error("Could not open image storage."));
    };

    request.onblocked = () => {
      dbPromise = null;
      reject(new Error("Image storage is blocked. Close other FlexiOrder tabs and try again."));
    };
  });

  return dbPromise;
};

export const saveMenuImage = async (key, image) => {
  if (!key || !image) return null;

  let blob = image;

  if (image.dataUrl) {
    const response = await fetch(image.dataUrl);
    blob = await response.blob();
  }

  if (!(blob instanceof Blob)) {
    throw new Error("The selected dish image is invalid.");
  }

  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    const store = transaction.objectStore(STORE_NAME);

    store.put({
      blob,
      name: image.name || blob.name || "dish-image",
      type: image.type || blob.type || "application/octet-stream",
      savedAt: new Date().toISOString(),
    }, key);

    transaction.oncomplete = () => resolve(key);
    transaction.onerror = () => reject(
      transaction.error || new Error("Could not save the dish image.")
    );
    transaction.onabort = () => reject(
      transaction.error || new Error("Dish image storage was interrupted.")
    );
  });
};

export const getMenuImage = async (key) => {
  if (!key) return null;

  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readonly");
    const request = transaction.objectStore(STORE_NAME).get(key);

    request.onsuccess = () => {
      const saved = request.result;

      if (!saved?.blob) {
        resolve(null);
        return;
      }

      const file = new File(
        [saved.blob],
        saved.name || "dish-image",
        { type: saved.type || saved.blob.type }
      );

      resolve(file);
    };

    request.onerror = () => reject(
      request.error || new Error("Could not retrieve the pending dish image.")
    );
  });
};

export const deleteMenuImage = async (key) => {
  if (!key) return;

  const db = await openDatabase();

  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(key);

    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(
      transaction.error || new Error("Could not remove the pending dish image.")
    );
  });
};
