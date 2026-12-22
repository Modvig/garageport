export function garageHub(env: Env) {
  return env.GARAGE_HUB.get(env.GARAGE_HUB.idFromName("garage"));
}
