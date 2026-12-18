import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudRain,
  CloudSnow,
  CloudSun,
  Sun,
} from "lucide-react";

export function getWeatherIconComponent(conditionKey) {
  switch (conditionKey) {
    case "clear":
      return Sun;
    case "partly_cloudy":
      return CloudSun;
    case "cloudy":
      return Cloud;
    case "fog":
    case "haze":
      return CloudFog;
    case "drizzle":
      return CloudDrizzle;
    case "rain":
    case "heavy_rain":
      return CloudRain;
    case "thunderstorm":
      return CloudLightning;
    case "snow":
      return CloudSnow;
    default:
      return CloudSun;
  }
}
