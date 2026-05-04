export interface DriveFile {
  id: string;
  name: string;
}

export interface GDriveClient {
  listFiles: (query: string, parentId: string) => Promise<DriveFile[]>;
  createFolder: (name: string, parentId: string) => Promise<string>;
  uploadFile: (localPath: string, name: string, parentId: string) => Promise<string>;
  deleteFile: (fileId: string) => Promise<void>;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})\.db$/;

async function ensureFolder(client: GDriveClient, name: string, parentId: string): Promise<string> {
  const existing = await client.listFiles(name, parentId);
  const folder = existing.find((f) => f.name === name);
  if (folder) return folder.id;
  return client.createFolder(name, parentId);
}

export async function getBackupFolderId(client: GDriveClient): Promise<string> {
  const zonafittId = await ensureFolder(client, 'zonafitt', 'root');
  return ensureFolder(client, 'db', zonafittId);
}

export async function uploadBackup(
  client: GDriveClient,
  localPath: string,
  folderId: string,
  fileName: string,
): Promise<string> {
  const existing = await client.listFiles(fileName, folderId);
  const old = existing.find((f) => f.name === fileName);
  if (old) {
    await client.deleteFile(old.id);
  }
  return client.uploadFile(localPath, fileName, folderId);
}

export async function listBackupFiles(
  client: GDriveClient,
  folderId: string,
): Promise<DriveFile[]> {
  return client.listFiles('', folderId);
}

export async function deleteOldBackups(
  client: GDriveClient,
  folderId: string,
  retainDays: number,
): Promise<number> {
  const files = await client.listFiles('', folderId);
  const now = new Date();
  const cutoff = new Date(now.getFullYear(), now.getMonth(), now.getDate() - retainDays);
  let deleted = 0;

  for (const file of files) {
    const match = DATE_RE.exec(file.name);
    if (!match) continue;
    const fileDate = new Date(
      parseInt(match[1], 10),
      parseInt(match[2], 10) - 1,
      parseInt(match[3], 10),
    );
    if (fileDate < cutoff) {
      await client.deleteFile(file.id);
      deleted++;
    }
  }

  return deleted;
}
