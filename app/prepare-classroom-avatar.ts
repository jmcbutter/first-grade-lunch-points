import {
  CLASSROOM_AVATAR_EDGE_PX,
  CLASSROOM_AVATAR_MAX_BYTES,
  CLASSROOM_AVATAR_MAX_SOURCE_BYTES,
  CLASSROOM_AVATAR_MIME_TYPE,
} from "./classroom-avatar";

const ACCEPTED_SOURCE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

function canvasBlob(canvas: HTMLCanvasElement, quality: number) {
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, CLASSROOM_AVATAR_MIME_TYPE, quality);
  });
}

export async function prepareClassroomAvatar(file: File) {
  if (!ACCEPTED_SOURCE_TYPES.has(file.type)) {
    throw new Error("Choose a PNG, JPEG, or WebP picture.");
  }
  if (file.size < 1 || file.size > CLASSROOM_AVATAR_MAX_SOURCE_BYTES) {
    throw new Error("Choose a picture that is 10 MB or smaller.");
  }

  let image: ImageBitmap;
  try {
    image = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("That picture could not be opened.");
  }

  try {
    if (image.width < 1 || image.height < 1) {
      throw new Error("That picture has invalid dimensions.");
    }

    const canvas = document.createElement("canvas");
    canvas.width = CLASSROOM_AVATAR_EDGE_PX;
    canvas.height = CLASSROOM_AVATAR_EDGE_PX;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("This browser cannot resize pictures.");

    const sourceSize = Math.min(image.width, image.height);
    const sourceX = (image.width - sourceSize) / 2;
    const sourceY = (image.height - sourceSize) / 2;
    context.clearRect(0, 0, CLASSROOM_AVATAR_EDGE_PX, CLASSROOM_AVATAR_EDGE_PX);
    context.drawImage(
      image,
      sourceX,
      sourceY,
      sourceSize,
      sourceSize,
      0,
      0,
      CLASSROOM_AVATAR_EDGE_PX,
      CLASSROOM_AVATAR_EDGE_PX,
    );

    const avatar = await canvasBlob(canvas, 0.82);
    if (!avatar || avatar.type !== CLASSROOM_AVATAR_MIME_TYPE) {
      throw new Error("This browser could not create a WebP avatar.");
    }
    if (avatar.size > CLASSROOM_AVATAR_MAX_BYTES) {
      throw new Error("That picture is still too large after resizing.");
    }
    return avatar;
  } finally {
    image.close();
  }
}
