# Star catalogue

`bsc5.bin` holds the 8,404 stars of magnitude 6.5 and brighter from the Yale Bright Star
Catalogue, 5th revised edition (Hoffleit & Warren 1991), as distributed by the NASA
Astronomical Data Center (catalogue V/50) and mirrored at
<http://tdc-www.harvard.edu/catalogs/bsc5.html> (file `ybsc5.gz`).

The catalogue is a NASA/ADC scientific data product, freely redistributable and
treated as public domain.

Each star is 8 bytes: J2000 right ascension and declination, V magnitude and B-V colour.
`tools/sky-stars.mjs` documents the format and rebuilds the file:

```bash
node tools/sky-stars.mjs path/to/ybsc5 6.5
```

The ground view precesses the J2000 positions to the date shown (about 0.36° by 2026) so
they share the frame of the Sun and satellites. Proper motion, nutation and aberration
(all well under a pixel at the widest view) are ignored.
