// Compare and replace the entire library in a single serialized IndexedDB transaction.
export async function openLibrary() {
  const db = await new Promise((resolve, reject) => {
    const open = indexedDB.open('master-mind', 1)
    open.onupgradeneeded = () => open.result.createObjectStore('library')
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
  const data = await new Promise((resolve, reject) => {
    const read = db.transaction('library').objectStore('library').get('current')
    read.onsuccess = () => resolve(read.result ?? { revision: 0, books: [], campaigns: [] })
    read.onerror = () => reject(read.error)
  })
  let last = Promise.resolve()
  const save = () => {
    const { books, campaigns } = structuredClone(data)
    last = last.catch(() => {}).then(() => new Promise((resolve, reject) => {
      const tx = db.transaction('library', 'readwrite')
      const store = tx.objectStore('library')
      const get = store.get('current')
      let failure
      get.onsuccess = () => {
        if ((get.result?.revision ?? 0) !== data.revision) {
          failure = Error('A newer tab saved changes. Export your work and reload.')
          tx.abort()
          return
        }
        try {
          store.put({ revision: data.revision + 1, books, campaigns }, 'current')
        } catch (error) {
          failure = error
          tx.abort()
        }
      }
      tx.oncomplete = () => { data.revision++; resolve() }
      tx.onabort = () => reject(failure || tx.error)
    }))
    return last
  }
  return { data, save }
}
