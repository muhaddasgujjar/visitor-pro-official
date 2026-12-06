import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform, Share } from 'react-native';

/**
 * Shares the roll call as a CSV text file through the system share sheet. The file is written to the
 * cache (the system may clear it; it is also replaced by the next export).
 */
export async function shareCsv(fileName: string, csv: string, dialogTitle: string): Promise<void> {
  if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) {
    await Share.share({ title: fileName, message: csv });
    return;
  }
  const file = new File(Paths.cache, fileName);
  file.create({ overwrite: true });
  await file.write(csv);
  await Sharing.shareAsync(file.uri, { mimeType: 'text/csv', UTI: 'public.comma-separated-values-text', dialogTitle });
}
