/** expo-file-system on Jest: files live in a map, so a test can read what the app wrote (the CSV export). */
export const writtenFiles = new Map<string, string>();

class MockDirectory {
  constructor(readonly uri: string) {}
}

export class File {
  readonly uri: string;
  constructor(dir: MockDirectory | string, name?: string) {
    this.uri = typeof dir === 'string' ? dir : `${dir.uri}${name ?? ''}`;
  }
  get name() {
    return this.uri.split('/').pop() ?? '';
  }
  get exists() {
    return writtenFiles.has(this.uri);
  }
  create() {
    writtenFiles.set(this.uri, '');
  }
  async write(content: string) {
    writtenFiles.set(this.uri, content);
  }
  async text() {
    return writtenFiles.get(this.uri) ?? '';
  }
  delete() {
    writtenFiles.delete(this.uri);
  }
}

export const Paths = { cache: new MockDirectory('file:///cache/'), document: new MockDirectory('file:///documents/') };
export const Directory = MockDirectory;
