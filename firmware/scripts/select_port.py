Import("env")

import glob


USB_GLOBS = (
    "/dev/cu.usbserial*",
    "/dev/cu.usbmodem*",
    "/dev/cu.wchusbserial*",
    "/dev/cu.SLAB_USBtoUART*",
    "/dev/cu.usb*",
    "/dev/ttyUSB*",
    "/dev/ttyACM*",
)


def usb_serial_ports() -> list[str]:
    ports: list[str] = []
    seen: set[str] = set()
    for pattern in USB_GLOBS:
        for path in sorted(glob.glob(pattern)):
            if path not in seen:
                seen.add(path)
                ports.append(path)
    return ports


def looks_like_usb_port(port: str) -> bool:
    name = port.rsplit("/", 1)[-1].lower()
    return name.startswith(
        ("cu.usb", "cu.wchusbserial", "cu.slab_usb", "ttyusb", "ttyacm", "com")
    )


targets = set(COMMAND_LINE_TARGETS)
needs_port = bool(targets & {"upload", "monitor", "uploadfs", "uploadfsota"})
configured = env.subst("$UPLOAD_PORT") or env.subst("$MONITOR_PORT")
ports = usb_serial_ports()

if configured and looks_like_usb_port(configured):
    print("GaragePort serial port: %s" % configured)
elif ports:
    port = ports[0]
    env.Replace(UPLOAD_PORT=port, MONITOR_PORT=port)
    print("GaragePort serial port: %s" % port)
    if len(ports) > 1:
        print("Other USB serial ports: %s" % ", ".join(ports[1:]))
elif needs_port:
    raise SystemExit(
        "ESP32 USB serial port not found.\n"
        "Plug the board in with a data cable, then run: pio device list\n"
        "Bluetooth serial ports are ignored."
    )
else:
    print("GaragePort serial port: none yet (ESP32 not plugged in)")
