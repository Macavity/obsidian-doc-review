# Build steps

1. Install the toolchain.
2. Configure the board:
    - Select the target `esp32`.
    - Set the flash size to 4 MB.
3. Build and flash.

- [ ] Check the serial console after flashing.
- [x] Tag the release.

```bash
idf.py set-target esp32
idf.py build flash monitor
```

```mermaid
graph LR
  Source --> Build
  Build --> Flash
  Flash --> Device
```

---

Done.
