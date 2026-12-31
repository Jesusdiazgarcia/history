export function combatDeviceId() {
  const key='dd5e-combat-device';
  const id=localStorage.getItem(key) || crypto.randomUUID();
  localStorage.setItem(key,id);
  return id;
}
