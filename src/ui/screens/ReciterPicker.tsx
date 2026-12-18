import React, { useEffect, useState } from 'react';
import { FlatList } from 'react-native';
import { recitationFor } from '../../player/playback';
import { favourites } from '../../storage/favourites';
import { settings, updateSettings } from '../../storage/settings';
import { attempt, Header, Row, SearchBox } from '../components';
import { useObservable } from '../hooks';
import { useCatalog, useNavigation } from '../navigation';

/** Picks the reciter used when starting from a surah. It is remembered for next time. */
export function ReciterPicker(props: { surahId: number }) {
  const { recitations, chapters } = useCatalog();
  const { back } = useNavigation();
  const starred = useObservable(favourites);
  const { recitationId } = useObservable(settings);
  const [current, setCurrent] = useState<number>();
  const [filter, setFilter] = useState('');

  useEffect(() => {
    recitationFor(props.surahId).then(
      found => setCurrent(found.id),
      console.warn,
    );
  }, [props.surahId, recitationId]);

  const query = filter.trim().toLowerCase();
  const visible = recitations
    .filter(item => item.surahIds.includes(props.surahId))
    .filter(item => item.reciterName.toLowerCase().includes(query))
    .sort(
      (a, b) => Number(starred.includes(b.id)) - Number(starred.includes(a.id)),
    );

  return (
    <>
      <Header
        title="Choose reciter"
        subtitle={`For ${
          chapters[props.surahId - 1]?.name_simple
        } and from now on`}
      />
      <SearchBox
        value={filter}
        onChange={setFilter}
        placeholder="Search reciters"
      />
      <FlatList
        data={visible}
        keyExtractor={item => String(item.id)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Row
            title={(starred.includes(item.id) ? '★ ' : '') + item.reciterName}
            subtitle={item.recitationName}
            highlighted={item.id === current}
            action={item.id === current ? '✓' : ''}
            onPress={() =>
              attempt(updateSettings({ recitationId: item.id }).then(back))
            }
          />
        )}
      />
    </>
  );
}
