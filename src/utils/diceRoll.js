export const parsePhysicalDiceResults = (input, diceSides) => {
  if (!Array.isArray(diceSides) || diceSides.length === 0) return null;
  const values = String(input).trim().split(/[,\s;]+/).map(Number);
  if (values.length !== diceSides.length) return null;
  const valid = values.every((value, index) =>
    Number.isInteger(value) && value >= 1 && value <= diceSides[index],
  );
  return valid ? values : null;
};
