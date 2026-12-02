AVALANCHE ATLAS — WEBSITE (NOT A STREAMLIT APP)

WHAT'S INCLUDED
- index.html: website structure
- styles.css: white/icy-blue mountain theme and responsive layout
- script.js: interactive map, DEM raster display, elevation/slope selector
- n34_e074_1arc_v3.tif: your provided DEM data

RUN IN VS CODE
1. Download and extract Avalanche_Atlas_Website.zip.
2. Install Visual Studio Code if it is not already installed.
3. In VS Code choose File > Open Folder and select the extracted Avalanche_Atlas_Website folder.
4. Install the "Live Server" extension (by Ritwick Dey) from Extensions.
5. In VS Code, right-click index.html and choose "Open with Live Server".
6. Your browser should open a local address similar to http://127.0.0.1:5500.
   Keep VS Code and Live Server running while viewing the site.

IMPORTANT
- Internet connection is required for Leaflet, map tiles, and GeoTIFF browser library loaded from CDNs.
- The website reads the bundled GeoTIFF when served through Live Server. Do not just double-click index.html; browsers block local file fetching.
- The upload control accepts another .tif/.tiff GeoTIFF.
- The current map displays elevation and calculates a simple slope layer from the DEM.
- It is not a validated AI avalanche susceptibility model and must not be used as a real avalanche warning/safety tool.

PUBLISH LATER
Once it works locally, publish the folder as a static website using GitHub Pages or Netlify. Keep index.html, styles.css, script.js and the DEM together. If the DEM file is too large for the chosen host, upload it separately to an appropriate static file host and update the DEM URL in script.js.
