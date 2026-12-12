---
cssclasses: wide
---

# Sensor tables

| Sensor | Bus | Address | Notes |
| --- | --- | --- | --- |
| BME280 | I2C | `0x76` | Temperature, humidity, pressure |
| SHT31 | I2C | `0x44` | Pin `ADDR` selects `0x44\|0x45` |
| DS18B20 | 1-Wire | — | Parasite power works up to 10 m |

## Error codes

| Code | Meaning | Action |
| ---- | ------- | ------ |
| E1   | Sensor not found | Check the wiring |
| E2   | Upload failed | Retry on next batch |
| E3   | Clock not set | Wait for time sync |

## Configuration keys

| Key | Type | Description |
| --- | --- | --- |
| `endpoint` | string | Server URL that receives every upload batch |
| `pattern` | string | Matches `a|b` or c \| d |
| `batch.size` | int | Readings per upload |
