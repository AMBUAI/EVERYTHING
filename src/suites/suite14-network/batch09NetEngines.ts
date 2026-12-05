import {
  analyzeIpv6,
  calcIpv4Subnet,
  formatMacAddress,
  parseIpv4ToUint32,
  uint32ToIpv4,
  type Ipv4SubnetResult,
} from './networkEngines';

export const OUI_DATASET_VERSION = 'IEEE-OUI-Curated-2026.05 (Embedded Offline Reference)';

export const IEEE_OUI_MAP: Record<string, string> = {
  '00:00:5E': 'ICANN / IANA VRRP Virtual Router',
  '00:0C:29': 'VMware, Inc.',
  '00:50:56': 'VMware, Inc.',
  '08:00:27': 'Oracle VirtualBox / PCS Systemtechnik GmbH',
  '52:54:00': 'QEMU / KVM Virtual NIC',
  '00:15:5D': 'Microsoft Corporation (Hyper-V)',
  '00:1C:42': 'Parallels International GmbH',
  '00:03:93': 'Apple, Inc.',
  '00:17:F2': 'Apple, Inc.',
  '28:CF:E9': 'Apple, Inc.',
  '3C:06:30': 'Apple, Inc.',
  'A4:83:E7': 'Apple, Inc.',
  'F0:18:98': 'Apple, Inc.',
  '00:1B:21': 'Intel Corporate',
  '00:1E:67': 'Intel Corporate',
  '3C:97:0E': 'Wistron InfoComm / Intel',
  '48:2A:E3': 'Intel Corporate',
  '8C:8D:28': 'Intel Corporate',
  'A4:34:D9': 'Intel Corporate',
  'B8:27:EB': 'Raspberry Pi Foundation',
  'DC:A6:32': 'Raspberry Pi Trading Ltd',
  'E4:5F:01': 'Raspberry Pi Trading Ltd',
  '2C:CF:67': 'Raspberry Pi Ltd',
  'D8:3A:DD': 'Raspberry Pi Ltd',
  '00:00:0C': 'Cisco Systems, Inc.',
  '00:1A:A1': 'Cisco Systems, Inc.',
  '00:26:0B': 'Cisco Systems, Inc.',
  '74:83:C2': 'Ubiquiti Inc.',
  '80:2A:A8': 'Ubiquiti Inc.',
  'F0:9F:C2': 'Ubiquiti Inc.',
  '18:E8:29': 'Ubiquiti Inc.',
  '50:C7:BF': 'TP-Link Technologies Co., Ltd.',
  'EC:08:6B': 'TP-Link Technologies Co., Ltd.',
  'C0:25:E9': 'TP-Link Technologies Co., Ltd.',
  'A0:F3:C1': 'TP-Link Technologies Co., Ltd.',
  '20:E5:2A': 'NETGEAR',
  '00:14:6C': 'NETGEAR',
  '04:D4:C4': 'ASUSTek COMPUTER INC.',
  '2C:FD:A1': 'ASUSTek COMPUTER INC.',
  '00:1E:8C': 'ASUSTek COMPUTER INC.',
  '00:14:22': 'Dell Inc.',
  '18:03:73': 'Dell Inc.',
  'F8:B1:56': 'Dell Inc.',
  '00:1A:4B': 'Hewlett Packard',
  '3C:D9:2B': 'Hewlett Packard Enterprise',
  '00:21:CC': 'Lenovo',
  '54:EE:75': 'Lenovo',
  '24:0A:C4': 'Espressif Inc. (ESP32)',
  '30:AE:A4': 'Espressif Inc. (ESP32)',
  'A4:CF:12': 'Espressif Inc. (ESP32)',
  '7C:9E:BD': 'Espressif Inc. (ESP32)',
  '00:E0:4C': 'Realtek Semiconductor Corp.',
  '52:54:4C': 'Realtek Semiconductor Corp.',
  '00:10:18': 'Broadcom',
  '00:16:3E': 'Xen / Xensource, Inc.',
  '3C:5A:B4': 'Google, Inc.',
  'F4:F5:D8': 'Google, Inc.',
  '54:60:09': 'Google, Inc.',
  '00:16:6F': 'Samsung Electronics Co., Ltd.',
  'CC:07:AB': 'Samsung Electronics Co., Ltd.',
  '00:11:32': 'Synology Incorporated',
  '4C:5E:0C': 'MikroTik / Routerboard',
  '00:0C:42': 'MikroTik / Routerboard',
  '00:1B:FC': 'ASUSTek / D-Link',
};

export function lookupMacVendor(input: string): {
  ok: boolean;
  error?: string;
  matched: boolean;
  prefix: string;
  vendor: string;
  locallyAdministered: boolean;
  datasetVersion: string;
} {
  const cleaned = input.trim().replace(/[:\-.]/g, '').toUpperCase();
  if (!/^[0-9A-F]{6,12}$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Enter at least 6 hexadecimal characters (OUI prefix) or a full 12-hex-digit MAC address.',
      matched: false,
      prefix: '',
      vendor: '',
      locallyAdministered: false,
      datasetVersion: OUI_DATASET_VERSION,
    };
  }
  const prefix = `${cleaned.slice(0, 2)}:${cleaned.slice(2, 4)}:${cleaned.slice(4, 6)}`;
  const firstByte = parseInt(cleaned.slice(0, 2), 16);
  const locallyAdministered = (firstByte & 2) === 2;
  const vendor = IEEE_OUI_MAP[prefix];

  if (vendor) {
    return {ok: true, matched: true, prefix, vendor, locallyAdministered, datasetVersion: OUI_DATASET_VERSION};
  }
  return {
    ok: true,
    matched: false,
    prefix,
    vendor: locallyAdministered
      ? 'Not matched in bundled IEEE OUI dataset (U/L bit indicates Locally Administered / Randomized MAC)'
      : 'Vendor could not be identified in bundled IEEE OUI dataset',
    locallyAdministered,
    datasetVersion: OUI_DATASET_VERSION,
  };
}

export function convertIpv4AllFormats(
  input: string,
  mode: 'auto' | 'dotted' | 'binary' | 'hex' | 'integer' = 'auto'
): {
  ok: boolean;
  error?: string;
  dotted: string;
  binaryGrouped: string;
  binaryPlain: string;
  hexWithPrefix: string;
  hexPlain: string;
  integer: number;
} {
  const fail = (error: string) => ({
    ok: false,
    error,
    dotted: '',
    binaryGrouped: '',
    binaryPlain: '',
    hexWithPrefix: '',
    hexPlain: '',
    integer: 0,
  });

  const s = input.trim();
  if (!s) return fail('Enter an IPv4 value in dotted-decimal, binary, hex, or integer form.');

  let num: number | null = null;
  if (mode === 'dotted' || (mode === 'auto' && s.includes('.') && !/^[01.]{35}$/.test(s))) {
    num = parseIpv4ToUint32(s);
  } else if (mode === 'binary' || (mode === 'auto' && /^[01.\s]{32,39}$/.test(s) && s.replace(/[.\s]/g, '').length === 32)) {
    const bits = s.replace(/[.\s]/g, '');
    if (/^[01]{32}$/.test(bits)) num = parseInt(bits, 2) >>> 0;
  } else if (mode === 'hex' || (mode === 'auto' && (/^0x[0-9a-fA-F]{1,8}$/.test(s) || /^[0-9a-fA-F]{8}$/.test(s)))) {
    const hex = s.replace(/^0x/i, '');
    if (/^[0-9a-fA-F]{1,8}$/.test(hex)) num = parseInt(hex, 16) >>> 0;
  } else if (mode === 'integer' || (mode === 'auto' && /^\d+$/.test(s))) {
    const n = Number(s);
    if (Number.isInteger(n) && n >= 0 && n <= 4294967295) num = n >>> 0;
  }

  if (num === null) {
    return fail('Invalid IPv4 representation (expected 0.0.0.0–255.255.255.255, 32-bit binary, 0x hex, or integer 0..4294967295).');
  }

  const binPlain = num.toString(2).padStart(32, '0');
  const hexPlain = num.toString(16).toUpperCase().padStart(8, '0');
  return {
    ok: true,
    dotted: uint32ToIpv4(num),
    binaryGrouped: `${binPlain.slice(0, 8)}.${binPlain.slice(8, 16)}.${binPlain.slice(16, 24)}.${binPlain.slice(24, 32)}`,
    binaryPlain: binPlain,
    hexWithPrefix: `0x${hexPlain}`,
    hexPlain,
    integer: num,
  };
}

export function calcIpRangeFromCidr(cidrInput: string, splitPrefix?: number): {
  ok: boolean;
  error?: string;
  subnet?: Ipv4SubnetResult;
  startAddress: string;
  endAddress: string;
  childSubnetCount: number | null;
} {
  const parts = cidrInput.trim().split('/');
  if (parts.length !== 2) {
    return {ok: false, error: 'Enter CIDR notation such as 192.168.10.0/24.', startAddress: '', endAddress: '', childSubnetCount: null};
  }
  const sub = calcIpv4Subnet(parts[0], parts[1]);
  if (!sub.ok) {
    return {ok: false, error: sub.error, startAddress: '', endAddress: '', childSubnetCount: null};
  }
  let childSubnetCount: number | null = null;
  if (splitPrefix !== undefined && Number.isInteger(splitPrefix) && splitPrefix >= sub.cidr && splitPrefix <= 32) {
    childSubnetCount = Math.pow(2, splitPrefix - sub.cidr);
  }
  return {
    ok: true,
    subnet: sub,
    startAddress: sub.networkAddress,
    endAddress: sub.broadcastAddress,
    childSubnetCount,
  };
}

export function validateDomainSyntax(rawDomain: string): {
  valid: boolean;
  asciiDomain: string;
  labels: string[];
  issues: string[];
  isIdn: boolean;
  note: string;
} {
  const trimmed = rawDomain.trim().replace(/\.$/, '');
  const issues: string[] = [];
  if (!trimmed) {
    return {valid: false, asciiDomain: '', labels: [], issues: ['Domain name cannot be empty.'], isIdn: false, note: ''};
  }
  if (/[\s/\\:?#]/.test(trimmed)) {
    return {valid: false, asciiDomain: trimmed, labels: [], issues: ['Enter a bare domain name without scheme, path, port, or spaces.'], isIdn: false, note: ''};
  }

  let asciiDomain = trimmed.toLowerCase();
  let isIdn = false;
  try {
    const parsed = new URL(`http://${trimmed}`);
    asciiDomain = parsed.hostname;
    isIdn = asciiDomain !== trimmed.toLowerCase();
  } catch {
    issues.push('Failed IDNA / Punycode domain encoding check.');
  }

  if (asciiDomain.length > 253) issues.push(`Total ASCII length ${asciiDomain.length} exceeds 253 octets (RFC 1035).`);
  const labels = asciiDomain.split('.');
  if (labels.length < 2) issues.push('Expected at least two labels (e.g. example.com).');

  labels.forEach((lbl, idx) => {
    if (!lbl) issues.push(`Label #${idx + 1} is empty (consecutive dots).`);
    else if (lbl.length > 63) issues.push(`Label "${lbl}" exceeds 63 characters.`);
    else if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(lbl)) {
      issues.push(`Label "${lbl}" has invalid characters or leading/trailing hyphen.`);
    }
  });

  const tld = labels[labels.length - 1] || '';
  if (labels.length >= 2 && /^\d+$/.test(tld)) {
    issues.push('Top-level domain label cannot be all-numeric.');
  }

  return {
    valid: issues.length === 0,
    asciiDomain,
    labels,
    issues,
    isIdn,
    note: 'Syntax validation only: this does not verify DNS registration, ownership, or availability.',
  };
}

export function buildFormattedDnsRecord(input: {
  type: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'TXT' | 'NS';
  host: string;
  ttl: number;
  value: string;
  priority?: number;
}): {ok: boolean; error?: string; zoneLine: string; normalizedHost: string; exampleHint: string} {
  const host = input.host.trim() || '@';
  const ttl = Math.max(1, Math.min(2147483647, Math.floor(Number(input.ttl) || 300)));
  const val = input.value.trim();

  if (!val) return {ok: false, error: 'Record target/value is required.', zoneLine: '', normalizedHost: host, exampleHint: ''};

  if (input.type === 'A') {
    if (parseIpv4ToUint32(val) === null) {
      return {ok: false, error: 'A record value must be a valid IPv4 address (e.g. 93.184.216.34).', zoneLine: '', normalizedHost: host, exampleHint: '93.184.216.34'};
    }
    return {ok: true, zoneLine: `${host}\t${ttl}\tIN\tA\t${val}`, normalizedHost: host, exampleHint: 'Points host to IPv4 address'};
  }
  if (input.type === 'AAAA') {
    const v6 = analyzeIpv6(val);
    if (!v6.ok) return {ok: false, error: v6.error || 'Invalid IPv6 address.', zoneLine: '', normalizedHost: host, exampleHint: '2001:db8::1'};
    return {ok: true, zoneLine: `${host}\t${ttl}\tIN\tAAAA\t${v6.compressed}`, normalizedHost: host, exampleHint: 'Points host to IPv6 address'};
  }
  if (input.type === 'MX') {
    const prio = Math.floor(Number(input.priority ?? 10));
    if (!Number.isInteger(prio) || prio < 0 || prio > 65535) {
      return {ok: false, error: 'MX priority must be 0–65535.', zoneLine: '', normalizedHost: host, exampleHint: '10 mail.example.com.'};
    }
    const syn = validateDomainSyntax(val);
    if (!syn.valid) return {ok: false, error: `Invalid MX mail server hostname: ${syn.issues[0]}`, zoneLine: '', normalizedHost: host, exampleHint: 'mail.example.com.'};
    const fqdn = val.endsWith('.') ? val : `${syn.asciiDomain}.`;
    return {ok: true, zoneLine: `${host}\t${ttl}\tIN\tMX\t${prio}\t${fqdn}`, normalizedHost: host, exampleHint: 'Lower priority number = preferred mail exchanger'};
  }
  if (input.type === 'CNAME' || input.type === 'NS') {
    const syn = validateDomainSyntax(val);
    if (!syn.valid) return {ok: false, error: `Invalid ${input.type} target hostname: ${syn.issues[0]}`, zoneLine: '', normalizedHost: host, exampleHint: 'target.example.com.'};
    const fqdn = val.endsWith('.') ? val : `${syn.asciiDomain}.`;
    return {ok: true, zoneLine: `${host}\t${ttl}\tIN\t${input.type}\t${fqdn}`, normalizedHost: host, exampleHint: `${input.type} canonical domain target`};
  }
  // TXT
  const escaped = val.replace(/"/g, '\\"');
  return {ok: true, zoneLine: `${host}\t${ttl}\tIN\tTXT\t"${escaped}"`, normalizedHost: host, exampleHint: 'e.g. v=spf1 include:_spf.example.com ~all'};
}

export function calcNetworkTimingStats(
  samples: Array<{ok: boolean; durationMs: number; status?: number; error?: string}>
): {
  attempts: number;
  succeeded: number;
  failed: number;
  failurePct: number;
  minMs: number | null;
  avgMs: number | null;
  maxMs: number | null;
  jitterMs: number | null;
} {
  const attempts = samples.length;
  const okSamples = samples.filter((s) => s.ok && Number.isFinite(s.durationMs));
  const succeeded = okSamples.length;
  const failed = attempts - succeeded;
  const failurePct = attempts > 0 ? Number(((failed / attempts) * 100).toFixed(1)) : 0;

  if (!succeeded) {
    return {attempts, succeeded, failed, failurePct, minMs: null, avgMs: null, maxMs: null, jitterMs: null};
  }
  const durs = okSamples.map((s) => s.durationMs);
  const minMs = Math.min(...durs);
  const maxMs = Math.max(...durs);
  const avgMs = Number((durs.reduce((s, n) => s + n, 0) / durs.length).toFixed(1));
  const jitterMs =
    durs.length > 1
      ? Number((durs.slice(1).reduce((s, v, idx) => s + Math.abs(v - durs[idx]), 0) / (durs.length - 1)).toFixed(1))
      : 0;
  return {attempts, succeeded, failed, failurePct, minMs, avgMs, maxMs, jitterMs};
}

export function validateWebhookUrl(rawUrl: string): {ok: boolean; error?: string; isHttps: boolean} {
  try {
    const u = new URL(rawUrl.trim());
    if (u.protocol !== 'https:' && u.protocol !== 'http:') {
      return {ok: false, error: 'Only http:// and https:// URLs are supported.', isHttps: false};
    }
    return {ok: true, isHttps: u.protocol === 'https:'};
  } catch {
    return {ok: false, error: 'Enter a valid URL starting with https:// or http://.', isHttps: false};
  }
}

export {analyzeIpv6, formatMacAddress};
