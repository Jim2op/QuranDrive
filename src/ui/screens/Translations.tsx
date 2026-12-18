import React, { useState } from 'react';
import { SectionList, Text } from 'react-native';
import { getTranslations } from '../../api/catalog';
import type { Translation } from '../../api/types';
import { settings, updateSettings } from '../../storage/settings';
import {
  attempt,
  Header,
  Loading,
  Row,
  SearchBox,
  SectionHeading,
  styles,
} from '../components';
import { useLoad, useObservable } from '../hooks';
import { useNavigation } from '../navigation';

/**
 * Translations listed by Quran.com, by language. Any number can be shown under each ayah, in the
 * order they were picked. None leaves the Arabic on its own.
 */
export function Translations() {
  const { data, failed, reload } = useLoad(getTranslations);
  const { translationIds } = useObservable(settings);
  const [filter, setFilter] = useState('');
  const { push } = useNavigation();

  const toggle = (id: number) =>
    attempt(
      updateSettings({
        translationIds: translationIds.includes(id)
          ? translationIds.filter(other => other !== id)
          : [...translationIds, id],
      }),
    );

  const query = filter.trim().toLowerCase();
  const all = data ?? [];
  const matches = all.filter(
    item =>
      !query ||
      item.language.toLowerCase().includes(query) ||
      item.name.toLowerCase().includes(query) ||
      item.author.toLowerCase().includes(query),
  );
  const chosen = translationIds.flatMap(
    id => all.find(item => item.id === id) ?? [],
  );
  const languages = [...new Set(matches.map(item => item.language))];
  const sections = [
    ...(chosen.length > 0 && !query
      ? [{ title: 'Shown now', data: chosen }]
      : []),
    ...languages.map(language => ({
      title: language,
      data: matches.filter(item => item.language === language),
    })),
  ];

  const row = (item: Translation) => {
    const on = translationIds.includes(item.id);
    return (
      <Row
        title={item.name}
        subtitle={item.author !== item.name ? item.author : undefined}
        highlighted={on}
        onPress={() => toggle(item.id)}
        action={on ? '✓' : '+'}
        actionLabel={on ? 'Hide translation' : 'Show translation'}
      />
    );
  };

  return (
    <>
      <Header
        title="Translations"
        subtitle={
          chosen.length === 0
            ? 'None chosen: only the Arabic is shown'
            : `${chosen.length} shown under each ayah, in this order`
        }
      />
      <Text
        style={[styles.accent, { paddingHorizontal: 20, paddingBottom: 12 }]}
        onPress={() => push({ name: 'stations' })}
        accessibilityRole="button"
      >
        Listen to a translation instead ›
      </Text>
      <SearchBox
        value={filter}
        onChange={setFilter}
        placeholder="Search language or translator"
      />
      {data ? (
        <SectionList
          sections={sections}
          keyExtractor={(item, i) => `${i}:${item.id}`}
          keyboardShouldPersistTaps="handled"
          stickySectionHeadersEnabled
          renderSectionHeader={({ section }) => (
            <SectionHeading title={section.title} />
          )}
          renderItem={({ item }) => row(item)}
          ListEmptyComponent={
            <Text style={[styles.subtitle, { padding: 20 }]}>No matches</Text>
          }
        />
      ) : (
        <Loading what="translations" failed={failed} onRetry={reload} />
      )}
    </>
  );
}
