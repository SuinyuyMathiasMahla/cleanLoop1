import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { longSide, quality } from '@/config/photos.json';
import { resizeFor } from '@/utils/photoSize';

export interface UploadablePhoto {
  uri: string;
  contentType: 'image/jpeg' | 'image/png';
}

/**
 * The photo as it is sent: a camera's full picture is several megabytes, more than anyone
 * looks at on a screen, so it is made smaller on the phone first. The size and quality are
 * in config/photos.json. A photo that cannot be read or already fits goes as it is.
 */
export async function photoToSend(uri: string): Promise<UploadablePhoto> {
  const original: UploadablePhoto = {
    uri,
    contentType: /^data:image\/png|\.png$/i.test(uri) ? 'image/png' : 'image/jpeg',
  };
  try {
    const full = await ImageManipulator.manipulate(uri).renderAsync();
    const size = resizeFor(full, longSide);
    if (!size) {
      full.release();
      return original;
    }
    const small = await ImageManipulator.manipulate(full).resize(size).renderAsync();
    // The full picture takes tens of megabytes of memory while it is open
    full.release();
    const saved = await small.saveAsync({ compress: quality, format: SaveFormat.JPEG });
    small.release();
    return { uri: saved.uri, contentType: 'image/jpeg' };
  } catch (err) {
    console.warn('Could not make the photo smaller', err);
    return original;
  }
}
