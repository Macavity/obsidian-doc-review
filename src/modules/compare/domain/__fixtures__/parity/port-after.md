---
title: Field sensor
updated: 2026-04-18
---

# Field sensor

The device samples temperature every 60 seconds and stores the reading in a ring buffer of fixed size.

**How retries work:** the client sends the batch once and retries with exponential backoff until the server confirms the upload.

See [[Setup guide]] and the [protocol notes](https://example.com/protocol) for the full message format.

## Sensors

| Sensor | Bus | Address |
| --- | --- | --- |
| BME280 | I2C | 0x76 |
| SHT31 | I2C | 0x44 |

Each sensor is read in turn; a failed read is retried once before the value is marked missing.

Firmware 2.0 adds over-the-air updates over the same connection.

## Configuration

| Key | Type | Description |
| --- | --- | --- |
| `endpoint` | string | Server URL that receives every upload and health ping |
| `token` | string | Bearer token sent with each request |
| `retry` | object | Retry policy for failed uploads |
| └ `.retry[]` | list | Delays between attempts in seconds |
| `batch.size` | int | Maximum queued readings; oldest dropped when full |
| `pattern` | string | Matches `a|b` or c \| d |

## Errors

| Code | Meaning | Action |
| --- | --- | --- |
| E1 | Sensor not found | Check the wiring |
| E3 | Clock not set | Wait for time sync |

## Start-up

- Power on the device and wait for the green light.

- Sync the clock with NTP.

- Connect to the network:
    - Try the saved network first.
    - Fall back to the setup access point after 30 seconds.

- Start sampling and uploading.

## Wiring

```mermaid
graph LR
  Sensor --> MCU
  MCU --> Radio
  Radio --> Gateway
```

```c
#define SAMPLE_MS 60000
int main(void) { return run(SAMPLE_MS); }
```

> [!note]
> Keep the antenna away from metal and water.

---

## Limits

| Limit | Value |
| ------- | ------------ |
| Buffer | 512 readings |
| Payload | 8 KB |

Questions go to the hardware team; include the serial number printed on the label.
