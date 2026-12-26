CREATE DATABASE IF NOT EXISTS webgis_puskesmas CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
CREATE DATABASE IF NOT EXISTS webgis_puskesmas_uji CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
SELECT VERSION() AS versi;
SELECT ROUND(ST_Distance(
  ST_GeomFromText('POINT(144.4248678889 -37.9510334167)', 4326, 'axis-order=long-lat'),
  ST_GeomFromText('POINT(143.9264955278 -37.6528211389)', 4326, 'axis-order=long-lat')
), 3) AS uji_flinders_buninyong_m;
