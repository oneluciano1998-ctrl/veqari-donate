export function isValidThaiTaxId(value: string): boolean {
  if (!/^\d{13}$/.test(value)) return false;
  const sum = value
    .slice(0, 12)
    .split("")
    .reduce((total, digit, index) => {
      return total + Number(digit) * (13 - index);
    }, 0);

  return (11 - (sum % 11)) % 10 === Number(value[12]);
}
