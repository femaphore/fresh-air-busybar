// The bar's time zone cities (GET /api/time/tzlist), packed into one string to
// keep the heap small. "Universal" (UTC) has no coordinates.

const PLACES =
  "Midway|28.21|-177.38;Adak|51.87|-176.63;Honolulu|21.31|-157.86;Anchorage|61.22|-149.9;Gambier|-23.12|-134.97;" +
  "Inland Empire|33.95|-117.4;Los Angeles|34.05|-118.24;San Francisco|37.77|-122.42;Tijuana|32.5|-117.0;" +
  "Chihuahua|28.64|-106.09;Denver|39.74|-104.98;Phoenix|33.45|-112.07;Chicago|41.85|-87.65;Costa Rica|9.93|-84.08;" +
  "Guadalajara|20.68|-103.35;Houston|29.76|-95.36;Mexico City|19.43|-99.13;Regina|50.45|-104.62;Atlanta|33.75|-84.39;" +
  "Bogota|4.61|-74.08;Boston|42.36|-71.06;Miami|25.77|-80.19;New York|40.71|-74.01;Philadelphia|39.95|-75.16;" +
  "Washington, D.C.|38.9|-77.04;Barbados|13.11|-59.62;Caracas|10.49|-66.88;Halifax|44.64|-63.58;Manaus|-3.1|-60.02;" +
  "St Johns|47.56|-52.71;Buenos Aires|-34.61|-58.38;Godthab|64.18|-51.72;Montevideo|-34.9|-56.19;Santiago|-33.46|-70.65;" +
  "Belo Horizonte|-19.92|-43.94;Rio de Janeiro|-22.91|-43.18;Sao Paulo|-23.55|-46.64;South Georgia|-54.28|-36.51;" +
  "Azores|37.74|-25.67;Cape Verde|14.93|-23.51;Casablanca|33.59|-7.61;London|51.51|-0.13;Amsterdam|52.37|4.89;" +
  "Belgrade|44.8|20.47;Berlin|52.52|13.41;Brazzaville|-4.27|15.28;Brussels|50.85|4.35;Madrid|40.42|-3.7;Milan|45.46|9.19;" +
  "Rome|41.89|12.51;Sarajevo|43.85|18.36;Amman|31.96|35.95;Athens|37.98|23.73;Beirut|33.89|35.5;Cairo|30.06|31.25;" +
  "Harare|-17.83|31.05;Helsinki|60.17|24.94;Jerusalem|31.77|35.22;Kaliningrad|54.71|20.51;Kyiv|50.45|30.52;" +
  "Windhoek|-22.56|17.08;Ankara|39.92|32.85;Baghdad|33.34|44.4;Istanbul|41.01|28.95;Kuwait|29.37|47.97;Minsk|53.9|27.57;" +
  "Moscow|55.75|37.62;Nairobi|-1.28|36.82;Tehran|35.69|51.42;Baku|40.38|49.89;Dubai|25.08|55.31;Samara|53.21|50.14;" +
  "Tbilisi|41.69|44.83;Yerevan|40.18|44.51;Kabul|34.53|69.17;Almaty|43.25|76.91;Ashgabat|37.95|58.38;Dushanbe|38.54|68.78;" +
  "Karachi|24.86|67.01;Lahore|31.56|74.35;Yekaterinburg|56.86|60.62;Colombo|6.94|79.85;Delhi|28.62|77.21;" +
  "Katmandu|27.7|85.32;Bishkek|42.87|74.59;Omsk|54.99|73.37;Rangoon|16.81|96.16;Bangkok|13.75|100.5;Jakarta|-6.21|106.85;" +
  "Krasnoyarsk|56.04|92.93;Novosibirsk|55.02|82.93;Beijing|39.91|116.4;Hong Kong|22.25|114.17;Irkutsk|52.3|104.29;" +
  "Kuala Lumpur|3.14|101.69;Perth|-31.95|115.86;Taipei|25.05|121.53;Ulaanbaatar|47.91|106.88;Zhengzhou|34.76|113.65;" +
  "Seoul|37.57|126.98;Tokyo|35.69|139.69;Yakutsk|62.03|129.72;Darwin|-12.46|130.84;Brisbane|-27.47|153.03;" +
  "Guam|13.47|144.75;Vladivostok|43.11|131.87;Adelaide|-34.93|138.6;Hobart|-42.88|147.33;Magadan|59.56|150.8;" +
  "Sydney|-33.87|151.21;Majuro|7.09|171.38;Auckland|-36.85|174.76;Fiji|-18.14|178.43;Tongatapu|-21.14|-175.2";

export function placeOfTimeZone(name: string): [number, number] | null {
  if (name === "" || name.indexOf(";") >= 0 || name.indexOf("|") >= 0) return null;
  const key = `;${name}|`;
  const start = `;${PLACES}`.indexOf(key);
  if (start < 0) return null;
  const end = PLACES.indexOf(";", start);
  const [, lat, lon] = PLACES.slice(start, end < 0 ? undefined : end).split("|");
  return [Number(lat), Number(lon)];
}
