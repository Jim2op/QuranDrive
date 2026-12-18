import React, { useState } from 'react';
import { FlatList } from 'react-native';
import { downloads } from '../../offline/downloads';
import { favourites, toggleFavourite } from '../../storage/favourites';
import { attempt, Header, Row, SearchBox } from '../components';
import { useObservable } from '../hooks';
import { useCatalog, useNavigation } from '../navigation';

export function Reciters() {
  const { recitations } = useCatalog();
  const { push } = useNavigation();
  const [filter, setFilter] = useState('');
  const starred = useObservable(favourites);
  const index = useObservable(downloads);

  const query = filter.trim().toLowerCase();
  const visible = recitations
    .filter(item => item.reciterName.toLowerCase().includes(query))
    .sort(
      (a, b) => Number(starred.includes(b.id)) - Number(starred.includes(a.id)),
    );

  return (
    <>
      <Header title="Reciters" />
      <SearchBox
        value={filter}
        onChange={setFilter}
        placeholder="Search reciters"
      />
      <FlatList
        data={visible}
        keyExtractor={item => String(item.id)}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => {
          const isStarred = starred.includes(item.id);
          const saved = index[item.id]?.length;
          return (
            <Row
              title={item.reciterName}
              subtitle={
                item.recitationName + (saved ? `  ·  ${saved} downloaded` : '')
              }
              onPress={() => push({ name: 'reciter', recitationId: item.id })}
              action={isStarred ? '★' : '☆'}
              actionLabel={isStarred ? 'Remove bookmark' : 'Bookmark reciter'}
              onAction={() => attempt(toggleFavourite(item.id))}
            />
          );
        }}
      />
    </>
  );
}
