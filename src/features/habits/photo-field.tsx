import { Image } from 'expo-image';
import { Camera, ImagePlus, Trash2 } from 'lucide-react-native';
import { Platform, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { Button } from '@/components/ui/button';
import { border, radius, space } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { PhotoError, pickPhoto, usePhotoUrl } from './photos';

/** The photo attached to something being edited. */
export type Photo =
  | { kind: 'none' }
  /** Already uploaded. */
  | { kind: 'stored'; path: string }
  /** Chosen just now; uploaded when the form is saved. */
  | { kind: 'picked'; uri: string };

export type PhotoFieldProps = {
  photo: Photo;
  onChange: (photo: Photo) => void;
  /** Told when choosing a photo fails, and cleared with null on the next try. */
  onError: (message: string | null) => void;
  /** What the photo belongs to, for screen readers: "this check-in". */
  attachedTo: string;
};

/** Shows the attached photo and lets the person take, choose, change or remove one. */
export function PhotoField({ photo, onChange, onError, attachedTo }: PhotoFieldProps) {
  const theme = useTheme();
  const storedUrl = usePhotoUrl(photo.kind === 'stored' ? photo.path : null);
  const uri = photo.kind === 'picked' ? photo.uri : storedUrl.data;

  async function choose(source: 'camera' | 'library') {
    onError(null);
    try {
      const picked = await pickPhoto(source);
      if (picked) onChange({ kind: 'picked', uri: picked });
    } catch (e) {
      onError(e instanceof PhotoError ? e.message : 'Could not open that photo. Try another one.');
    }
  }

  return (
    <View style={styles.root}>
      <AppText variant="label">Photo (optional)</AppText>
      {photo.kind !== 'none' ? (
        <View style={[styles.frame, { borderColor: theme.outline, backgroundColor: theme.surfaceAlt }]}>
          {uri ? (
            <Image
              source={{ uri }}
              style={styles.photo}
              contentFit="cover"
              accessibilityLabel={`Photo attached to ${attachedTo}`}
            />
          ) : (
            <AppText variant="small" soft center>
              {storedUrl.isError ? 'Could not load the photo.' : 'Loading photo...'}
            </AppText>
          )}
        </View>
      ) : null}
      <View style={styles.actions}>
        {Platform.OS !== 'web' ? (
          <Button
            label="Take photo"
            tone="plain"
            icon={<Camera size={18} color={theme.text} strokeWidth={2.5} />}
            onPress={() => choose('camera')}
          />
        ) : null}
        <Button
          label={photo.kind === 'none' ? 'Choose photo' : 'Change'}
          tone="plain"
          icon={<ImagePlus size={18} color={theme.text} strokeWidth={2.5} />}
          onPress={() => choose('library')}
        />
        {photo.kind !== 'none' ? (
          <Button
            label="Remove"
            tone="plain"
            icon={<Trash2 size={18} color={theme.text} strokeWidth={2.5} />}
            onPress={() => onChange({ kind: 'none' })}
          />
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: space.sm,
  },
  frame: {
    aspectRatio: 4 / 3,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: radius.lg,
    borderWidth: border.width,
  },
  photo: {
    width: '100%',
    height: '100%',
  },
  actions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: space.sm,
  },
});
