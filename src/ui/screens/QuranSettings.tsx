import React, { useState } from 'react';
import { Pressable, SectionList, StyleSheet, Text, View } from 'react-native';
import { useActiveTrack } from 'react-native-track-player';
import { downloads } from '../../offline/downloads';
import { translationDownloads } from '../../offline/translationDownloads';
import { isStationTrack, playStation } from '../../player/playback';
import { favourites } from '../../storage/favourites';
import { settings, updateSettings } from '../../storage/settings';
import { useQuranChoices } from '../choices';
import {
  attempt,
  Header,
  Loading,
  Row,
  SearchBox,
  styles as shared,
} from '../components';
import { useObservable } from '../hooks';
import { useCatalog, useNavigation, type SettingsSection } from '../navigation';
import { colours } from '../theme';

type Item = {
  key: string;
  title: string;
  subtitle?: string;
  on?: boolean;
  onPress: () => void;
  action?: string;
  actionLabel?: string;
  onAction?: () => void;
};

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/**
 * Reciter, translations and translation audio on one screen. Each section shows what is chosen;
 * tap it to open its list and change it.
 */
export function QuranSettings(props: { open?: SettingsSection }) {
  const { recitations } = useCatalog();
  const { push } = useNavigation();
  const choices = useQuranChoices();
  const { translationIds } = useObservable(settings);
  const starred = useObservable(favourites);
  const saved = useObservable(downloads);
  const savedAudio = useObservable(translationDownloads);
  const track = useActiveTrack();
  const playingStation = isStationTrack(track) ? track.stationId : undefined;

  const [open, setOpen] = useState<SettingsSection | undefined>(props.open);
  const [filter, setFilter] = useState('');
  const query = filter.trim().toLowerCase();
  const toggle = (section: SettingsSection) => {
    setFilter('');
    setOpen(open === section ? undefined : section);
  };

  const reciterItems = (): Item[] =>
    recitations
      .filter(
        item =>
          !query ||
          item.reciterName.toLowerCase().includes(query) ||
          item.recitationName.toLowerCase().includes(query),
      )
      .sort(
        (a, b) =>
          Number(starred.includes(b.id)) - Number(starred.includes(a.id)),
      )
      .map(item => {
        const count = saved[item.id]?.length;
        return {
          key: `r${item.id}`,
          title: (starred.includes(item.id) ? '★ ' : '') + item.reciterName,
          subtitle:
            item.recitationName + (count ? `  ·  ${count} downloaded` : ''),
          on: item.id === choices.reciter?.id,
          onPress: () => attempt(updateSettings({ recitationId: item.id })),
          action: '›',
          actionLabel: `Surahs and downloads for ${item.reciterName}`,
          onAction: () => push({ name: 'reciter', recitationId: item.id }),
        };
      });

  const translationItems = (): Item[] => {
    const all = choices.translations ?? [];
    const matches = all.filter(
      item =>
        !query ||
        item.language.toLowerCase().includes(query) ||
        item.name.toLowerCase().includes(query) ||
        item.author.toLowerCase().includes(query),
    );
    // Chosen ones first, in the order they are shown.
    const ordered = [
      ...choices.shown.filter(item => matches.includes(item)),
      ...matches.filter(item => !translationIds.includes(item.id)),
    ];
    return ordered.map(item => {
      const on = translationIds.includes(item.id);
      return {
        key: `t${item.id}`,
        title: item.name,
        subtitle:
          item.author !== item.name
            ? `${item.language} · ${item.author}`
            : item.language,
        on,
        onPress: () =>
          attempt(
            updateSettings({
              translationIds: on
                ? translationIds.filter(id => id !== item.id)
                : [...translationIds, item.id],
            }),
          ),
        action: on ? '✓' : '+',
        actionLabel: on ? 'Hide translation' : 'Show translation',
      };
    });
  };

  const audioItems = (): Item[] => {
    const matches = (name: string) =>
      !query || name.toLowerCase().includes(query);
    return [
      ...(choices.audios ?? [])
        .filter(item => matches(item.name))
        .map(item => {
          const count = savedAudio[item.id]?.length ?? 0;
          return {
            key: `a${item.id}`,
            title: item.name,
            subtitle:
              'By surah' +
              (count ? `  ·  ${plural(count, 'surah')} downloaded` : ''),
            on: item.id === choices.audio?.id,
            onPress: () =>
              attempt(updateSettings({ translationAudioId: item.id })),
            action: '›',
            actionLabel: `Surahs and downloads for ${item.name}`,
            onAction: () =>
              push({ name: 'translationAudio', audioId: item.id }),
          };
        }),
      ...(choices.stations ?? [])
        .filter(item => matches(item.name))
        .map(item => {
          const live = item.id === playingStation;
          return {
            key: `s${item.id}`,
            title: item.name,
            subtitle: live ? '● Playing live' : 'Live station: tap to listen',
            on: live,
            onPress: () => attempt(playStation(item)),
            action: '▶',
            actionLabel: `Play ${item.name}`,
          };
        }),
    ];
  };

  const sections: {
    id: SettingsSection;
    label: string;
    value: string;
    loading: boolean;
    data: Item[];
  }[] = [
    {
      id: 'reciter',
      label: 'Reciter',
      value: choices.reciter
        ? `${choices.reciter.reciterName} · ${choices.reciter.recitationName}`
        : '…',
      loading: false,
      data: open === 'reciter' ? reciterItems() : [],
    },
    {
      id: 'translations',
      label: 'Translations under each ayah',
      value:
        choices.translations === undefined
          ? '…'
          : choices.shown.length === 0
          ? 'None: Arabic only'
          : choices.shown.map(item => item.name).join(', '),
      loading: open === 'translations' && choices.translations === undefined,
      data: open === 'translations' ? translationItems() : [],
    },
    {
      id: 'audio',
      label: 'Translation audio',
      value: choices.audio?.name ?? (choices.audios ? 'None available' : '…'),
      loading: open === 'audio' && choices.audios === undefined,
      data: open === 'audio' ? audioItems() : [],
    },
  ];

  return (
    <>
      <Header
        title="Reciter & translations"
        subtitle="Everything the Quran tab plays and shows. Tap one to change it."
      />
      <SectionList
        sections={sections}
        keyExtractor={item => item.key}
        keyboardShouldPersistTaps="handled"
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <>
            <Pressable
              style={({ pressed }) => [
                styles.card,
                (pressed || open === section.id) && styles.cardOpen,
              ]}
              onPress={() => toggle(section.id)}
              accessibilityRole="button"
              accessibilityState={{ expanded: open === section.id }}
            >
              <View style={styles.cardText}>
                <Text style={shared.subtitle}>{section.label}</Text>
                <Text style={shared.title} numberOfLines={2}>
                  {section.value}
                </Text>
              </View>
              <Text style={styles.chevron}>
                {open === section.id ? 'Done' : 'Change'}
              </Text>
            </Pressable>
            {open === section.id && (
              <SearchBox
                value={filter}
                onChange={setFilter}
                placeholder={
                  section.id === 'reciter'
                    ? 'Search reciters'
                    : section.id === 'translations'
                    ? 'Search language or translator'
                    : 'Search translation audio'
                }
              />
            )}
            {section.loading && (
              <Loading what={section.label.toLowerCase()} failed={false} />
            )}
          </>
        )}
        renderItem={({ item }) => (
          <Row
            title={item.title}
            subtitle={item.subtitle}
            highlighted={item.on}
            onPress={item.onPress}
            action={item.action ?? (item.on ? '✓' : undefined)}
            actionLabel={item.actionLabel}
            onAction={item.onAction}
          />
        )}
      />
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 8,
    padding: 16,
    borderRadius: 16,
    backgroundColor: colours.surface,
    borderWidth: 1,
    borderColor: colours.border,
  },
  cardOpen: { borderColor: colours.accent },
  cardText: { flex: 1, gap: 2 },
  chevron: { color: colours.accent, fontSize: 18, fontWeight: '700' },
});
