import Decimal from 'decimal.js';

export function validateLatLon(lat: number, lon: number): {ok: true} | {ok: false; error: string} {
  if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
    return {ok: false, error: 'Latitude must be between -90° and +90°.'};
  }
  if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
    return {ok: false, error: 'Longitude must be between -180° and +180°.'};
  }
  return {ok: true};
}

export function calcHaversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0088;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function calcSphericalCosinesKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371.0088;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const cosVal = Math.min(1, Math.max(-1, Math.sin(phi1) * Math.sin(phi2) + Math.cos(phi1) * Math.cos(phi2) * Math.cos(toRad(lon2 - lon1))));
  return R * Math.acos(cosVal);
}

export function calcGreatCircleDistance(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number,
  method: 'haversine' | 'spherical_cosines' = 'haversine'
): {ok: true; km: number; meters: number; miles: number; nauticalMiles: number} | {ok: false; error: string} {
  const v1 = validateLatLon(lat1, lon1);
  if (!v1.ok) return v1;
  const v2 = validateLatLon(lat2, lon2);
  if (!v2.ok) return v2;
  const km = method === 'haversine' ? calcHaversineKm(lat1, lon1, lat2, lon2) : calcSphericalCosinesKm(lat1, lon1, lat2, lon2);
  return {
    ok: true,
    km: Number(km.toFixed(3)),
    meters: Math.round(km * 1000),
    miles: Number((km * 0.621371192).toFixed(3)),
    nauticalMiles: Number((km / 1.852).toFixed(3)),
  };
}

export function calcMultiWaypointRoute(
  waypoints: Array<{label: string; lat: number; lon: number}>,
  method: 'haversine' | 'spherical_cosines' = 'haversine'
): {
  ok: true;
  legs: Array<{from: string; to: string; km: number; miles: number}>;
  totalKm: number;
  totalMiles: number;
} | {ok: false; error: string} {
  if (waypoints.length < 2) return {ok: false, error: 'Add at least 2 waypoints.'};
  for (const w of waypoints) {
    const v = validateLatLon(w.lat, w.lon);
    if (!v.ok) return {ok: false, error: `${w.label || 'Waypoint'}: ${v.error}`};
  }
  const legs: Array<{from: string; to: string; km: number; miles: number}> = [];
  let totalKm = 0;
  for (let i = 0; i < waypoints.length - 1; i++) {
    const a = waypoints[i];
    const b = waypoints[i + 1];
    const km = method === 'haversine' ? calcHaversineKm(a.lat, a.lon, b.lat, b.lon) : calcSphericalCosinesKm(a.lat, a.lon, b.lat, b.lon);
    totalKm += km;
    legs.push({from: a.label || `Stop ${i + 1}`, to: b.label || `Stop ${i + 2}`, km: Number(km.toFixed(2)), miles: Number((km * 0.621371).toFixed(2))});
  }
  return {
    ok: true,
    legs,
    totalKm: Number(totalKm.toFixed(2)),
    totalMiles: Number((totalKm * 0.621371).toFixed(2)),
  };
}

export function decimalToDmsParts(val: number, isLat: boolean): {
  deg: number;
  min: number;
  sec: number;
  dir: 'N' | 'S' | 'E' | 'W';
  formatted: string;
} {
  const dir = isLat ? (val >= 0 ? 'N' : 'S') : (val >= 0 ? 'E' : 'W');
  const abs = Math.abs(val);
  const deg = Math.floor(abs);
  const remMin = (abs - deg) * 60;
  const min = Math.floor(remMin);
  const sec = Number(((remMin - min) * 60).toFixed(2));
  return {deg, min, sec, dir, formatted: `${deg}° ${min}' ${sec}" ${dir}`};
}

export function decimalToDdmParts(val: number, isLat: boolean): {
  deg: number;
  decimalMinutes: number;
  dir: 'N' | 'S' | 'E' | 'W';
  formatted: string;
} {
  const dir = isLat ? (val >= 0 ? 'N' : 'S') : (val >= 0 ? 'E' : 'W');
  const abs = Math.abs(val);
  const deg = Math.floor(abs);
  const decimalMinutes = Number(((abs - deg) * 60).toFixed(4));
  return {deg, decimalMinutes, dir, formatted: `${deg}° ${decimalMinutes}' ${dir}`};
}

export function dmsToDecimal(deg: number, min: number, sec: number, dir: 'N' | 'S' | 'E' | 'W'): {ok: true; value: number} | {ok: false; error: string} {
  if (deg < 0 || min < 0 || min >= 60 || sec < 0 || sec >= 60) {
    return {ok: false, error: 'Degrees must be >= 0; minutes and seconds must be in [0, 60).'};
  }
  const sign = dir === 'S' || dir === 'W' ? -1 : 1;
  const val = Number((sign * (deg + min / 60 + sec / 3600)).toFixed(6));
  const limit = dir === 'N' || dir === 'S' ? 90 : 180;
  if (Math.abs(val) > limit) return {ok: false, error: `Coordinate exceeds ±${limit}°.`};
  return {ok: true, value: val};
}

export function ddmToDecimal(deg: number, decimalMinutes: number, dir: 'N' | 'S' | 'E' | 'W'): {ok: true; value: number} | {ok: false; error: string} {
  if (deg < 0 || decimalMinutes < 0 || decimalMinutes >= 60) {
    return {ok: false, error: 'Degrees must be >= 0 and decimal minutes in [0, 60).'};
  }
  const sign = dir === 'S' || dir === 'W' ? -1 : 1;
  const val = Number((sign * (deg + decimalMinutes / 60)).toFixed(6));
  const limit = dir === 'N' || dir === 'S' ? 90 : 180;
  if (Math.abs(val) > limit) return {ok: false, error: `Coordinate exceeds ±${limit}°.`};
  return {ok: true, value: val};
}

// Convert a wall-clock YYYY-MM-DDTHH:mm in a given IANA timeZone to UTC epoch ms accurately (DST-safe)
export function zonedDateTimeToUtcMs(dateYmd: string, timeHm: string, timeZone: string): number {
  const mD = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateYmd.trim());
  const mT = /^(\d{1,2}):(\d{2})$/.exec(timeHm.trim());
  if (!mD || !mT) return NaN;
  const y = Number(mD[1]);
  const mo = Number(mD[2]);
  const d = Number(mD[3]);
  const h = Number(mT[1]);
  const min = Number(mT[2]);

  const utcGuess = Date.UTC(y, mo - 1, d, h, min, 0);
  const getOffsetMs = (ms: number) => {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(new Date(ms));
    const map: Record<string, string> = {};
    for (const p of parts) map[p.type] = p.value;
    const hr = Number(map.hour) === 24 ? 0 : Number(map.hour);
    const asUtc = Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day), hr, Number(map.minute), Number(map.second));
    return asUtc - ms;
  };
  const off1 = getOffsetMs(utcGuess);
  const adj1 = utcGuess - off1;
  const off2 = getOffsetMs(adj1);
  return utcGuess - off2;
}

export function calcFlightDuration(input: {
  depDate: string;
  depTime: string;
  depTz: string;
  arrDate: string;
  arrTime: string;
  arrTz: string;
}): {
  ok: true;
  durationMinutes: number;
  formatted: string;
  tzOffsetDiffHours: number;
} | {ok: false; error: string} {
  try {
    const depMs = zonedDateTimeToUtcMs(input.depDate, input.depTime, input.depTz);
    const arrMs = zonedDateTimeToUtcMs(input.arrDate, input.arrTime, input.arrTz);
    if (!Number.isFinite(depMs) || !Number.isFinite(arrMs)) {
      return {ok: false, error: 'Invalid date, time, or timezone identifier.'};
    }
    const diffMin = Math.round((arrMs - depMs) / 60000);
    if (diffMin <= 0) {
      return {ok: false, error: 'Arrival instant must be after departure instant (check dates/timezones).'};
    }
    const hrs = Math.floor(diffMin / 60);
    const mins = diffMin % 60;
    const getOffMin = (ms: number, tz: string) => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(new Date(ms));
      const map: Record<string, string> = {};
      for (const p of parts) map[p.type] = p.value;
      const hr = Number(map.hour) === 24 ? 0 : Number(map.hour);
      const asUtc = Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day), hr, Number(map.minute));
      return Math.round((asUtc - ms) / 60000);
    };
    const depOff = getOffMin(depMs, input.depTz);
    const arrOff = getOffMin(arrMs, input.arrTz);
    return {
      ok: true,
      durationMinutes: diffMin,
      formatted: `${hrs}h ${mins}m`,
      tzOffsetDiffHours: Number(((arrOff - depOff) / 60).toFixed(2)),
    };
  } catch (e) {
    return {ok: false, error: e instanceof Error ? e.message : 'Timezone computation error.'};
  }
}

export function compareTravelTimeZones(dateYmd: string, timeHm: string, origTz: string, destTz: string): {
  ok: true;
  origFormatted: string;
  destFormatted: string;
  diffHours: number;
  dayShiftNote: string;
} | {ok: false; error: string} {
  try {
    const instantMs = zonedDateTimeToUtcMs(dateYmd, timeHm, origTz);
    if (!Number.isFinite(instantMs)) return {ok: false, error: 'Invalid date/time/timezone.'};
    const fmt = (tz: string) =>
      new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(instantMs));
    const ymdInTz = (tz: string) => {
      const p = new Intl.DateTimeFormat('en-CA', {timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit'}).format(new Date(instantMs));
      return p;
    };
    const origYmd = ymdInTz(origTz);
    const destYmd = ymdInTz(destTz);
    const dayShiftNote = origYmd === destYmd ? 'Same calendar day' : destYmd > origYmd ? 'Next day at destination (+1 day)' : 'Previous day at destination (-1 day)';

    const offsetMin = (tz: string) => {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }).formatToParts(new Date(instantMs));
      const map: Record<string, string> = {};
      for (const x of parts) map[x.type] = x.value;
      const hr = Number(map.hour) === 24 ? 0 : Number(map.hour);
      const asUtc = Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day), hr, Number(map.minute));
      return Math.round((asUtc - instantMs) / 60000);
    };
    const diffHours = Number(((offsetMin(destTz) - offsetMin(origTz)) / 60).toFixed(2));
    return {ok: true, origFormatted: fmt(origTz), destFormatted: fmt(destTz), diffHours, dayShiftNote};
  } catch (e) {
    return {ok: false, error: e instanceof Error ? e.message : 'Invalid timezone.'};
  }
}

export function convertTravelCurrency(amountStr: string, rateStr: string): {
  ok: true;
  converted: string;
  inverseRate: string;
} | {ok: false; error: string} {
  const amt = Number(amountStr);
  const rate = Number(rateStr);
  if (!Number.isFinite(amt) || amt < 0 || !Number.isFinite(rate) || rate <= 0) {
    return {ok: false, error: 'Amount must be >= 0 and exchange rate must be > 0.'};
  }
  const res = new Decimal(amt).times(rate);
  const inv = new Decimal(1).div(rate);
  return {ok: true, converted: res.toFixed(2), inverseRate: inv.toFixed(6)};
}

export function calcPassportValidityCountdown(expiryYmd: string, todayYmd: string, bufferMonths = 6): {
  ok: true;
  daysRemaining: number;
  recommendedRenewBeforeYmd: string;
  isExpired: boolean;
  withinBufferWindow: boolean;
} | {ok: false; error: string} {
  const exp = new Date(`${expiryYmd}T00:00:00Z`);
  const today = new Date(`${todayYmd}T00:00:00Z`);
  if (Number.isNaN(exp.getTime()) || Number.isNaN(today.getTime())) {
    return {ok: false, error: 'Valid YYYY-MM-DD expiry and reference dates required.'};
  }
  const daysRemaining = Math.floor((exp.getTime() - today.getTime()) / 86400000);
  const renew = new Date(exp);
  renew.setUTCMonth(renew.getUTCMonth() - Math.max(0, Math.round(bufferMonths)));
  const recommendedRenewBeforeYmd = renew.toISOString().slice(0, 10);
  return {
    ok: true,
    daysRemaining,
    recommendedRenewBeforeYmd,
    isExpired: daysRemaining < 0,
    withinBufferWindow: today >= renew,
  };
}

export function calcHotelCostSplit(totalCostStr: string, nights: number, guests: number): {
  ok: true;
  perNight: string;
  perPersonTotal: string;
  perPersonPerNight: string;
} | {ok: false; error: string} {
  const total = Number(totalCostStr);
  if (!Number.isFinite(total) || total < 0 || nights < 1 || guests < 1) {
    return {ok: false, error: 'Total cost >= 0, nights >= 1, and guests >= 1 required.'};
  }
  const dTotal = new Decimal(total);
  return {
    ok: true,
    perNight: dTotal.div(nights).toFixed(2),
    perPersonTotal: dTotal.div(guests).toFixed(2),
    perPersonPerNight: dTotal.div(nights).div(guests).toFixed(2),
  };
}

export interface GroupExpenseItem {
  id: string;
  description: string;
  amount: string;
  paidBy: string;
  participants: string[];
}

export function settleGroupExpenses(members: string[], expenses: GroupExpenseItem[]): {
  totalSpend: string;
  balances: Array<{member: string; paid: string; share: string; net: string}>;
  settlements: Array<{from: string; to: string; amount: string}>;
} {
  const paidMap = new Map<string, Decimal>();
  const shareMap = new Map<string, Decimal>();
  for (const m of members) {
    paidMap.set(m, new Decimal(0));
    shareMap.set(m, new Decimal(0));
  }

  let totalSpend = new Decimal(0);
  for (const exp of expenses) {
    const amt = Number(exp.amount);
    if (!Number.isFinite(amt) || amt <= 0) continue;
    const dAmt = new Decimal(amt);
    totalSpend = totalSpend.plus(dAmt);
    paidMap.set(exp.paidBy, (paidMap.get(exp.paidBy) || new Decimal(0)).plus(dAmt));

    const validParts = exp.participants.filter((p) => members.includes(p));
    const list = validParts.length > 0 ? validParts : members;
    if (list.length === 0) continue;
    // Exact cents split
    const centsTotal = dAmt.times(100).round().toNumber();
    const baseCents = Math.floor(centsTotal / list.length);
    let rem = centsTotal - baseCents * list.length;
    for (const p of list) {
      const extra = rem > 0 ? 1 : 0;
      if (rem > 0) rem--;
      const piece = new Decimal(baseCents + extra).div(100);
      shareMap.set(p, (shareMap.get(p) || new Decimal(0)).plus(piece));
    }
  }

  const balances = members.map((member) => {
    const paid = paidMap.get(member) || new Decimal(0);
    const share = shareMap.get(member) || new Decimal(0);
    const net = paid.minus(share);
    return {
      member,
      paid: paid.toFixed(2),
      share: share.toFixed(2),
      net: net.toFixed(2),
    };
  });

  const debtors = balances
    .map((b) => ({member: b.member, amt: new Decimal(b.net)}))
    .filter((x) => x.amt.lt('-0.005'))
    .map((x) => ({member: x.member, owed: x.amt.neg()}))
    .sort((a, b) => b.owed.minus(a.owed).toNumber());

  const creditors = balances
    .map((b) => ({member: b.member, credit: new Decimal(b.net)}))
    .filter((x) => x.credit.gt('0.005'))
    .sort((a, b) => b.credit.minus(a.credit).toNumber());

  const settlements: Array<{from: string; to: string; amount: string}> = [];
  let di = 0;
  let ci = 0;
  while (di < debtors.length && ci < creditors.length) {
    const d = debtors[di];
    const c = creditors[ci];
    const pay = Decimal.min(d.owed, c.credit);
    if (pay.gt('0.005')) {
      settlements.push({from: d.member, to: c.member, amount: pay.toFixed(2)});
    }
    d.owed = d.owed.minus(pay);
    c.credit = c.credit.minus(pay);
    if (d.owed.lte('0.005')) di++;
    if (c.credit.lte('0.005')) ci++;
  }

  return {totalSpend: totalSpend.toFixed(2), balances, settlements};
}

export function calcRoadTripFuel(input: {
  distance: number;
  distanceUnit: 'km' | 'mi';
  economyValue: number;
  economyUnit: 'L_per_100km' | 'mpg_us';
  fuelPricePerUnit: number;
  roundTrip: boolean;
}): {
  ok: true;
  totalDistanceKm: number;
  fuelLiters: number;
  fuelGallons: number;
  estimatedCost: string;
} | {ok: false; error: string} {
  if (input.distance <= 0 || input.economyValue <= 0 || input.fuelPricePerUnit < 0) {
    return {ok: false, error: 'Distance and fuel economy must be > 0; fuel price >= 0.'};
  }
  const mult = input.roundTrip ? 2 : 1;
  const distKm = (input.distanceUnit === 'km' ? input.distance : input.distance * 1.609344) * mult;
  const distMi = (input.distanceUnit === 'mi' ? input.distance : input.distance / 1.609344) * mult;

  let liters = 0;
  let gallons = 0;
  if (input.economyUnit === 'L_per_100km') {
    liters = (distKm / 100) * input.economyValue;
    gallons = liters / 3.785411784;
  } else {
    gallons = distMi / input.economyValue;
    liters = gallons * 3.785411784;
  }
  const cost =
    input.economyUnit === 'L_per_100km'
      ? new Decimal(liters).times(input.fuelPricePerUnit)
      : new Decimal(gallons).times(input.fuelPricePerUnit);
  return {
    ok: true,
    totalDistanceKm: Number(distKm.toFixed(1)),
    fuelLiters: Number(liters.toFixed(2)),
    fuelGallons: Number(gallons.toFixed(2)),
    estimatedCost: cost.toFixed(2),
  };
}

export function calcTravelSpeed(distanceKm: number, elapsedMinutes: number): {
  ok: true;
  kmh: number;
  mph: number;
  knots: number;
} | {ok: false; error: string} {
  if (!Number.isFinite(distanceKm) || distanceKm <= 0 || !Number.isFinite(elapsedMinutes) || elapsedMinutes <= 0) {
    return {ok: false, error: 'Distance and elapsed time must be > 0.'};
  }
  const hrs = elapsedMinutes / 60;
  const kmh = distanceKm / hrs;
  return {
    ok: true,
    kmh: Number(kmh.toFixed(2)),
    mph: Number((kmh * 0.621371).toFixed(2)),
    knots: Number((kmh / 1.852).toFixed(2)),
  };
}

export function calcTripDayCounts(depYmd: string, retYmd: string, todayYmd: string): {
  ok: true;
  exclusiveDays: number;
  inclusiveDays: number;
  nights: number;
  daysUntilDeparture: number;
} | {ok: false; error: string} {
  const dep = new Date(`${depYmd}T00:00:00Z`);
  const ret = new Date(`${retYmd}T00:00:00Z`);
  const today = new Date(`${todayYmd}T00:00:00Z`);
  if (Number.isNaN(dep.getTime()) || Number.isNaN(ret.getTime()) || Number.isNaN(today.getTime())) {
    return {ok: false, error: 'Valid YYYY-MM-DD dates required.'};
  }
  if (ret < dep) return {ok: false, error: 'Return date cannot precede departure date.'};
  const nights = Math.round((ret.getTime() - dep.getTime()) / 86400000);
  return {
    ok: true,
    exclusiveDays: nights,
    inclusiveDays: nights + 1,
    nights,
    daysUntilDeparture: Math.round((dep.getTime() - today.getTime()) / 86400000),
  };
}

export function buildLocationShareUrls(lat: number, lon: number, label = ''): {
  ok: true;
  osmUrl: string;
  googleMapsUrl: string;
  geoUri: string;
} | {ok: false; error: string} {
  const v = validateLatLon(lat, lon);
  if (!v.ok) return v;
  const la = Number(lat.toFixed(6));
  const lo = Number(lon.toFixed(6));
  const q = label.trim() ? `?q=${encodeURIComponent(label.trim())}` : '';
  return {
    ok: true,
    osmUrl: `https://www.openstreetmap.org/?mlat=${la}&mlon=${lo}#map=15/${la}/${lo}`,
    googleMapsUrl: `https://www.google.com/maps/search/?api=1&query=${la},${lo}`,
    geoUri: `geo:${la},${lo}${q}`,
  };
}
