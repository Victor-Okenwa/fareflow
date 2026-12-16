export interface MapPoint {
  lat: number;
  lng: number;
  areaLabel: string;
  isSimulatedLocation: true;
}

export const ENUGU_CENTER: { lat: number; lng: number } = {
  lat: 6.4584,
  lng: 7.5464,
};

const ENUGU_HUBS: Array<{
  keywords: readonly string[];
  lat: number;
  lng: number;
  label: string;
}> = [
  {
    keywords: ["new haven", "chime"],
    lat: 6.4589,
    lng: 7.5228,
    label: "New Haven",
  },
  {
    keywords: ["ogbete", "coal camp"],
    lat: 6.4375,
    lng: 7.4922,
    label: "Ogbete / Coal Camp",
  },
  {
    keywords: ["holy ghost", "old park", "ogui"],
    lat: 6.4419,
    lng: 7.4986,
    label: "Holy Ghost / Old Park",
  },
  {
    keywords: ["abakpa", "nike"],
    lat: 6.4912,
    lng: 7.5158,
    label: "Abakpa Nike",
  },
  {
    keywords: ["independence layout"],
    lat: 6.4408,
    lng: 7.5336,
    label: "Independence Layout",
  },
  {
    keywords: ["trans-ekulu", "trans ekulu"],
    lat: 6.4801,
    lng: 7.4969,
    label: "Trans-Ekulu",
  },
  {
    keywords: ["garriki", "agbani", "mayor"],
    lat: 6.4046,
    lng: 7.4972,
    label: "Garriki / Agbani Rd",
  },
  {
    keywords: ["unec", "kenyatta"],
    lat: 6.4252,
    lng: 7.5082,
    label: "UNEC / Kenyatta",
  },
  {
    keywords: ["emene"],
    lat: 6.4735,
    lng: 7.5812,
    label: "Emene",
  },
];

function deterministicOffset(id: string): { dLat: number; dLng: number } {
  let hash = 0;
  for (let i = 0; i < id.length; i++) {
    hash = (hash * 31 + id.charCodeAt(i)) | 0;
  }
  const latNorm = ((hash & 0xff) / 255 - 0.5) * 0.004;
  const lngNorm = (((hash >> 8) & 0xff) / 255 - 0.5) * 0.004;
  return { dLat: latNorm, dLng: lngNorm };
}

function matchHub(text: string) {
  const lower = text.toLowerCase();
  return ENUGU_HUBS.find((hub) =>
    hub.keywords.some((kw) => lower.includes(kw))
  );
}

export function resolveVehicleMapPosition(vehicle: {
  id: string;
  routeLabel: string | null;
}): MapPoint {
  const hub = matchHub(vehicle.routeLabel ?? "");
  const baseLat = hub?.lat ?? ENUGU_CENTER.lat;
  const baseLng = hub?.lng ?? ENUGU_CENTER.lng;
  const { dLat, dLng } = deterministicOffset(vehicle.id);

  return {
    lat: Number((baseLat + dLat).toFixed(6)),
    lng: Number((baseLng + dLng).toFixed(6)),
    areaLabel: hub?.label ?? "Enugu Metro",
    isSimulatedLocation: true,
  };
}

export function resolveStationMapPosition(station: {
  id: string;
  name: string;
  address: string;
}): MapPoint {
  const hub = matchHub(`${station.name} ${station.address}`);
  const baseLat = hub?.lat ?? ENUGU_CENTER.lat;
  const baseLng = hub?.lng ?? ENUGU_CENTER.lng;
  const { dLat, dLng } = deterministicOffset(`station:${station.id}`);

  return {
    lat: Number((baseLat + dLat * 0.6).toFixed(6)),
    lng: Number((baseLng + dLng * 0.6).toFixed(6)),
    areaLabel: hub?.label ?? "Enugu Metro",
    isSimulatedLocation: true,
  };
}
