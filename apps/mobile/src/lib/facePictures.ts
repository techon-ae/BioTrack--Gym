import { Platform } from "react-native";
import { File } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";

/** Wide enough to judge a face, small enough to send quickly on mobile data. */
const WIDTH = 640;

/** Removes a picture from the phone's temporary files. Faces are not left lying around. */
function remove(uri: string) {
  if (Platform.OS === "web") return;
  try {
    new File(uri).delete();
  } catch {
    // Already gone; the system clears temporary files anyway.
  }
}

/**
 * The upload for a punch with its picture: made smaller, added as a JPEG file, and the files on
 * the phone deleted by `cleanUp` once the request is over.
 */
export async function facePunchForm(fields: Record<string, string | number>, picture: string) {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.append(name, String(value));
  const made: string[] = [picture];
  const cleanUp = () => made.forEach(remove);
  try {
    const rendered = await ImageManipulator.manipulate(picture).resize({ width: WIDTH }).renderAsync();
    const { uri } = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.85 });
    made.push(uri);
    if (Platform.OS === "web") form.append("selfie", await (await fetch(uri)).blob(), "selfie.jpg");
    // Expo's fetch uploads a File object; the old { uri } form is not supported.
    else form.append("selfie", new File(uri) as unknown as Blob);
  } catch (error) {
    cleanUp();
    throw error;
  }
  return { form, cleanUp };
}
