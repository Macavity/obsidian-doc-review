# Release notes

**Version 1.2:** uploads are now sent in batches, which cuts the radio time by about half. See [[Sensor tables]] for the new configuration keys and the [protocol notes](https://example.com/protocol) for the message format.

The device samples temperature every 30 seconds and keeps the last 512 readings in a ring buffer, so a short network outage loses nothing.

**Known issue:** after a power cut the clock starts at the epoch until the first time sync; readings taken before that carry error code E3.

> [!tip]
> Keep the antenna away from metal parts of the housing.

Questions go to the hardware team; include the serial number printed on the label.
