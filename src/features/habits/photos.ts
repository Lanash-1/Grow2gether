import { useQuery } from '@tanstack/react-query';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import type { LocalDate } from '@/lib/dates';
import { getSupabase } from '@/lib/supabase';

const BUCKET = 'checkin-photos';
/** Longest side of an uploaded photo, in pixels. */
const MAX_SIDE = 1280;
/** How long a link to a photo works, in seconds. */
const LINK_LIFETIME = 3600;

/** A problem worth telling the person about as written. */
export class PhotoError extends Error {}

/**
 * Lets the person take or choose a photo, then shrinks it. Resolves to the
 * local file to upload, or null if they backed out.
 */
export async function pickPhoto(source: 'camera' | 'library'): Promise<string | null> {
  let result: ImagePicker.ImagePickerResult;
  if (source === 'camera') {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      throw new PhotoError('Camera access is off. Allow it in your settings to take a photo.');
    }
    result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], quality: 1 });
  } else {
    result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
  }
  if (result.canceled || result.assets.length === 0) return null;

  const asset = result.assets[0];
  const scale = Math.min(1, MAX_SIDE / Math.max(asset.width, asset.height));
  const context = ImageManipulator.manipulate(asset.uri);
  if (scale < 1) context.resize({ width: Math.round(asset.width * scale) });
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  return saved.uri;
}

/**
 * Uploads a picked photo and resolves to its path in storage. Photos live
 * under their owner and the habit or goal they belong to, which is what
 * decides who may see them.
 */
async function upload(userId: string, belongsTo: string, name: string, uri: string): Promise<string> {
  const path = `${userId}/${belongsTo}/${name}.jpg`;
  const bytes = await (await fetch(uri)).arrayBuffer();
  const { error } = await getSupabase()
    .storage.from(BUCKET)
    .upload(path, bytes, { contentType: 'image/jpeg' });
  if (error) throw error;
  return path;
}

/** Uploads a picked photo for a check-in. */
export function uploadCheckinPhoto(
  userId: string,
  habitId: string,
  date: LocalDate,
  uri: string,
): Promise<string> {
  return upload(userId, habitId, `${date}-${Date.now()}`, uri);
}

/** Uploads a picked photo for an update on a goal. */
export function uploadGoalPhoto(userId: string, goalId: string, uri: string): Promise<string> {
  return upload(userId, goalId, String(Date.now()), uri);
}

/** Deletes a photo that is no longer attached to anything. Failure only leaves a stray file. */
export async function removePhoto(path: string): Promise<void> {
  await getSupabase().storage.from(BUCKET).remove([path]);
}

/** A temporary link to a stored photo, for display. */
export function usePhotoUrl(path: string | null | undefined) {
  return useQuery({
    queryKey: ['photo-url', path],
    enabled: !!path,
    // Refetch well before the link runs out.
    staleTime: (LINK_LIFETIME - 600) * 1000,
    queryFn: async (): Promise<string> => {
      const { data, error } = await getSupabase()
        .storage.from(BUCKET)
        .createSignedUrl(path!, LINK_LIFETIME);
      if (error) throw error;
      return data.signedUrl;
    },
  });
}
