// The game also runs inside a Claude artifact, where sensors and downloads go
// through the host. Everywhere else this returns an empty host.

export async function claudeHost(win = window) {
  const c = win.claude; if (!c?.use) return { embedded: false };
  const get = async (name) => { try { return await c.use(name); } catch { return null; } };
  const [permissions, downloads] = await Promise.all([get('permissions'), get('downloads')]);
  return {
    embedded: true,
    motion: permissions?.request ? () => permissions.request(['motion']) : null,
    save: downloads?.save ? async (filename, data) => { try { await downloads.save({ filename, data }); return true; } catch { return false; } } : null,
  };
}
