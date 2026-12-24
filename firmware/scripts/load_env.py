Import("env")

from pathlib import Path


def parse_env(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    if not path.exists():
        return values
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip().strip('"').strip("'")
    return values


project_dir = Path(env["PROJECT_DIR"])
dotenv = parse_env(project_dir.parent / ".env")

required = ["WIFI_SSID", "WIFI_PASSWORD", "DEVICE_TOKEN", "WORKER_URL"]
missing = [key for key in required if not dotenv.get(key)]
if missing:
    raise SystemExit(
        "Missing firmware settings in ../.env: " + ", ".join(missing)
    )

worker_url = dotenv["WORKER_URL"].rstrip("/")
if not worker_url.startswith("https://"):
    raise SystemExit("WORKER_URL must start with https://")


def c_string(value: str) -> str:
    escaped = value.replace("\\", "\\\\").replace('"', '\\"')
    return '\\"' + escaped + '\\"'


flags = [
    f"-DWIFI_SSID={c_string(dotenv['WIFI_SSID'])}",
    f"-DWIFI_PASSWORD={c_string(dotenv['WIFI_PASSWORD'])}",
    f"-DDEVICE_TOKEN={c_string(dotenv['DEVICE_TOKEN'])}",
    f"-DWORKER_URL={c_string(worker_url)}",
    f"-DDRY_RUN={1 if dotenv.get('DRY_RUN', '1') != '0' else 0}",
    f"-DRELAY_PIN={int(dotenv.get('RELAY_PIN', '26'))}",
    f"-DRELAY_ACTIVE_LOW={1 if dotenv.get('RELAY_ACTIVE_LOW', '1') != '0' else 0}",
]

env.Append(CPPDEFINES=[])
env.Append(BUILD_FLAGS=flags)
print("GaragePort firmware: DRY_RUN=%s RELAY_PIN=%s" % (
    "1" if dotenv.get("DRY_RUN", "1") != "0" else "0",
    dotenv.get("RELAY_PIN", "26"),
))
