---
title: Field sensor
updated: 2026-03-02
---

# Field sensor

The device samples temperature every 30 seconds and stores the reading in a ring buffer of fixed size.

**Upload behaviour:** the client sends the batch once and waits for the server to confirm the upload.

See [[Setup guide]] and the [protocol notes](https://example.com/protocol) for the message format.

The old serial debug console is available on pin 4 at 115200 baud while the board is powered.

## Sensors

| Sensor | Bus   | Address |
| ------ | ----- | ------- |
| BME280 | I2C   | 0x76    |
| SHT31  | I2C   | 0x44    |

Each sensor is read in turn; a failed read is retried once before the value is marked missing.

## Configuration

| Key | Type | Description |
| --- | --- | --- |
| `endpoint` | string | Server URL that receives every upload batch |
| `token` | string | Bearer token sent with each request |
| `retry` | object | Retry policy for failed uploads |
| `batch.size` | int | Readings per upload, counted before compression |
| `pattern` | string | Matches `a|b` or c \| d |

## Errors

| Code | Meaning | Action |
| --- | --- | --- |
| E1 | Sensor not found | Check the wiring |
| E2 | Upload failed | Retry on next batch |
| E3 | Clock not set | Wait for time sync |

## Start-up

- Power on the device and wait for the green light.

- Connect to the network:
    - Try the saved network first.
    - Fall back to the setup access

- Start sampling and uploading.

## Wiring

```mermaid
graph LR
  Sensor --> MCU
  MCU --> Radio
```

```c
#define SAMPLE_MS 30000
int main(void) { return run(SAMPLE_MS); }
```

> [!note]
> Keep the antenna away from metal parts of the housing.

---

## Limits

| Limit | Value |
| --- | --- |
| Buffer | 512 readings |
| Payload | 8 KB |

Questions go to the hardware team; include the serial number printed on the label.
