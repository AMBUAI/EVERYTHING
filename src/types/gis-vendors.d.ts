declare module 'ngeohash' {
  export function encode(latitude: number, longitude: number, numberOfChars?: number): string;
  export function decode(hashString: string): {latitude: number; longitude: number; error: {latitude: number; longitude: number}};
  export function decode_bbox(hashString: string): [number, number, number, number];
  export function neighbors(hashString: string): string[];
  export function neighbor(hashString: string, direction: [number, number]): string;
  const ngeohash: {
    encode: typeof encode;
    decode: typeof decode;
    decode_bbox: typeof decode_bbox;
    neighbors: typeof neighbors;
    neighbor: typeof neighbor;
  };
  export default ngeohash;
}

declare module 'open-location-code' {
  export interface CodeArea {
    latitudeLo: number;
    longitudeLo: number;
    latitudeHi: number;
    longitudeHi: number;
    latitudeCenter: number;
    longitudeCenter: number;
    codeLength: number;
  }
  export class OpenLocationCode {
    isValid(code: string): boolean;
    isShort(code: string): boolean;
    isFull(code: string): boolean;
    encode(latitude: number, longitude: number, codeLength?: number): string;
    decode(code: string): CodeArea;
    shorten(code: string, latitude: number, longitude: number): string;
    recoverNearest(shortCode: string, referenceLatitude: number, referenceLongitude: number): string;
  }
  const pkg: {
    OpenLocationCode: typeof OpenLocationCode;
  };
  export default pkg;
}

declare module 'utm' {
  export function fromLatLon(
    latitude: number,
    longitude: number,
    forceZoneNum?: number
  ): {
    easting: number;
    northing: number;
    zoneNum: number;
    zoneLetter: string;
  };
  export function toLatLon(
    easting: number,
    northing: number,
    zoneNum: number,
    zoneLetter?: string,
    northern?: boolean,
    strict?: boolean
  ): {
    latitude: number;
    longitude: number;
  };
}
