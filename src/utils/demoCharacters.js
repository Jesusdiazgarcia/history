export const removeDemoCharacters = (characters, demoCharacters) => {
  if (!Array.isArray(characters) || !Array.isArray(demoCharacters)) return [];
  const demoIds = new Set(
    demoCharacters.map((character) =>
      typeof character === 'string' ? character : character?.id,
    ),
  );
  return characters.filter((character) => !demoIds.has(character?.id));
};
