import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/app-text';
import { border, radius } from '@/theme/tokens';
import { useTheme } from '@/theme/use-theme';

import { usePhotoUrl } from './photos';

export type StoredPhotoProps = {
  /** Where the photo is in storage. */
  path: string;
  /** What the photo shows, for screen readers: "Photo from Ana's check-in". */
  label: string;
};

/** A photo from storage, in a frame that holds its place while it loads. */
export function StoredPhoto({ path, label }: StoredPhotoProps) {
  const theme = useTheme();
  const photo = usePhotoUrl(path);
  return (
    <View style={[styles.frame, { borderColor: theme.outline, backgroundColor: theme.surfaceAlt }]}>
      {photo.data ? (
        <Image
          source={{ uri: photo.data }}
          style={styles.photo}
          contentFit="cover"
          accessibilityLabel={label}
        />
      ) : (
        <AppText variant="small" soft center>
          {photo.isError ? 'Could not load the photo.' : 'Loading photo...'}
        </AppText>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    // Kept to a comfortable size on wide screens.
    width: '100%',
    maxWidth: 440,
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
});
