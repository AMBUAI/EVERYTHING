export interface Ipv4SubnetResult {
  ok: boolean;
  error?: string;
  ip: string;
  cidr: number;
  networkAddress: string;
  broadcastAddress: string;
  subnetMask: string;
  wildcardMask: string;
  firstHost: string;
  lastHost: string;
  totalAddresses: number;
  usableHosts: number;
  ipClass: string;
  scope: string;
  binaryIp: string;
  binaryMask: string;
}

export interface Ipv6AnalysisResult {
  ok: boolean;
  error?: string;
  expanded: string;
  compressed: string;
  prefixLength: number;
  networkPrefix: string;
  classification: string;
}

export interface MacFormatResult {
  ok: boolean;
  error?: string;
  bareUpper: string;
  colonUpper: string;
  hyphenUpper: string;
  dotLower: string;
  transmissionType: 'Unicast' | 'Multicast';
  administration: 'Universally Administered (OUI)' | 'Locally Administered';
}

export interface PortEntry {
  port: number;
  protocol: 'TCP' | 'UDP' | 'TCP/UDP';
  service: string;
  description: string;
}

export const PORT_DATABASE: PortEntry[] = [
  {port: 20, protocol: 'TCP', service: 'FTP-DATA', description: 'File Transfer Protocol data channel'},
  {port: 21, protocol: 'TCP', service: 'FTP', description: 'File Transfer Protocol control channel'},
  {port: 22, protocol: 'TCP', service: 'SSH / SFTP', description: 'Secure Shell remote login and file transfer'},
  {port: 23, protocol: 'TCP', service: 'Telnet', description: 'Unencrypted remote terminal protocol (legacy)'},
  {port: 25, protocol: 'TCP', service: 'SMTP', description: 'Simple Mail Transfer Protocol relay'},
  {port: 53, protocol: 'TCP/UDP', service: 'DNS', description: 'Domain Name System queries and zone transfers'},
  {port: 67, protocol: 'UDP', service: 'DHCP Server', description: 'Dynamic Host Configuration Protocol server'},
  {port: 68, protocol: 'UDP', service: 'DHCP Client', description: 'Dynamic Host Configuration Protocol client'},
  {port: 69, protocol: 'UDP', service: 'TFTP', description: 'Trivial File Transfer Protocol'},
  {port: 80, protocol: 'TCP', service: 'HTTP', description: 'Hypertext Transfer Protocol (unencrypted web)'},
  {port: 110, protocol: 'TCP', service: 'POP3', description: 'Post Office Protocol v3 mail retrieval'},
  {port: 123, protocol: 'UDP', service: 'NTP', description: 'Network Time Protocol clock synchronization'},
  {port: 135, protocol: 'TCP', service: 'MS-RPC', description: 'Microsoft Endpoint Mapper / RPC'},
  {port: 139, protocol: 'TCP', service: 'NetBIOS-SSN', description: 'NetBIOS Session Service'},
  {port: 143, protocol: 'TCP', service: 'IMAP', description: 'Internet Message Access Protocol'},
  {port: 161, protocol: 'UDP', service: 'SNMP', description: 'Simple Network Management Protocol agent'},
  {port: 162, protocol: 'UDP', service: 'SNMPTRAP', description: 'SNMP Trap notifications'},
  {port: 179, protocol: 'TCP', service: 'BGP', description: 'Border Gateway Protocol routing'},
  {port: 389, protocol: 'TCP/UDP', service: 'LDAP', description: 'Lightweight Directory Access Protocol'},
  {port: 443, protocol: 'TCP/UDP', service: 'HTTPS / QUIC', description: 'HTTP over TLS (443/TCP) and HTTP/3 QUIC (443/UDP)'},
  {port: 445, protocol: 'TCP', service: 'SMB / CIFS', description: 'Microsoft-DS file sharing over TCP'},
  {port: 465, protocol: 'TCP', service: 'SMTPS', description: 'SMTP over implicit TLS'},
  {port: 500, protocol: 'UDP', service: 'ISAKMP / IKE', description: 'IPsec VPN key exchange'},
  {port: 514, protocol: 'UDP', service: 'Syslog', description: 'System logging daemon'},
  {port: 587, protocol: 'TCP', service: 'SMTP Submission', description: 'Authenticated email submission with STARTTLS'},
  {port: 636, protocol: 'TCP', service: 'LDAPS', description: 'LDAP over TLS'},
  {port: 853, protocol: 'TCP', service: 'DoT', description: 'DNS over TLS'},
  {port: 873, protocol: 'TCP', service: 'rsync', description: 'Remote file synchronization'},
  {port: 993, protocol: 'TCP', service: 'IMAPS', description: 'IMAP over TLS'},
  {port: 995, protocol: 'TCP', service: 'POP3S', description: 'POP3 over TLS'},
  {port: 1194, protocol: 'UDP', service: 'OpenVPN', description: 'OpenVPN tunnel endpoint'},
  {port: 1433, protocol: 'TCP', service: 'MSSQL', description: 'Microsoft SQL Server database'},
  {port: 1521, protocol: 'TCP', service: 'Oracle DB', description: 'Oracle database listener'},
  {port: 1883, protocol: 'TCP', service: 'MQTT', description: 'IoT message telemetry transport'},
  {port: 2049, protocol: 'TCP/UDP', service: 'NFS', description: 'Network File System'},
  {port: 2375, protocol: 'TCP', service: 'Docker REST', description: 'Unencrypted Docker API socket'},
  {port: 3306, protocol: 'TCP', service: 'MySQL / MariaDB', description: 'MySQL relational database server'},
  {port: 3389, protocol: 'TCP/UDP', service: 'RDP', description: 'Remote Desktop Protocol'},
  {port: 5060, protocol: 'TCP/UDP', service: 'SIP', description: 'Session Initiation Protocol (VoIP)'},
  {port: 5432, protocol: 'TCP', service: 'PostgreSQL', description: 'PostgreSQL database server'},
  {port: 5672, protocol: 'TCP', service: 'AMQP', description: 'RabbitMQ / AMQP messaging'},
  {port: 5900, protocol: 'TCP', service: 'VNC', description: 'Virtual Network Computing remote desktop'},
  {port: 6379, protocol: 'TCP', service: 'Redis', description: 'Redis in-memory data store'},
  {port: 8000, protocol: 'TCP', service: 'HTTP Alt', description: 'Common development HTTP server port'},
  {port: 8080, protocol: 'TCP', service: 'HTTP Proxy / Alt', description: 'Alternate HTTP web / proxy port'},
  {port: 8443, protocol: 'TCP', service: 'HTTPS Alt', description: 'Alternate HTTPS web console port'},
  {port: 9200, protocol: 'TCP', service: 'Elasticsearch', description: 'Elasticsearch HTTP REST interface'},
  {port: 27017, protocol: 'TCP', service: 'MongoDB', description: 'MongoDB database server'},
  {port: 51820, protocol: 'UDP', service: 'WireGuard', description: 'WireGuard VPN tunnel'},
];

export function parseIpv4ToUint32(ip: string): number | null {
  const parts = ip.trim().split('.');
  if (parts.length !== 4) return null;
  let val = 0;
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    if (part.length > 1 && part.startsWith('0')) return null;
    const n = Number(part);
    if (n < 0 || n > 255) return null;
    val = ((val << 8) | n) >>> 0;
  }
  return val;
}

export function uint32ToIpv4(n: number): string {
  return [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255].join('.');
}

export function subnetMaskToCidr(maskStr: string): number | null {
  const maskNum = parseIpv4ToUint32(maskStr);
  if (maskNum === null) return null;
  const bin = maskNum.toString(2).padStart(32, '0');
  if (!/^1*0*$/.test(bin)) return null;
  return bin.indexOf('0') === -1 ? 32 : bin.indexOf('0');
}

export function calcIpv4Subnet(ipStr: string, cidrOrMask: number | string): Ipv4SubnetResult {
  const fail = (error: string): Ipv4SubnetResult => ({
    ok: false,
    error,
    ip: '',
    cidr: 0,
    networkAddress: '',
    broadcastAddress: '',
    subnetMask: '',
    wildcardMask: '',
    firstHost: '',
    lastHost: '',
    totalAddresses: 0,
    usableHosts: 0,
    ipClass: '',
    scope: '',
    binaryIp: '',
    binaryMask: '',
  });

  const ipNum = parseIpv4ToUint32(ipStr);
  if (ipNum === null) return fail('Enter a valid dotted-decimal IPv4 address (e.g. 192.168.1.10).');

  let cidr: number;
  if (typeof cidrOrMask === 'number') {
    if (!Number.isInteger(cidrOrMask) || cidrOrMask < 0 || cidrOrMask > 32) {
      return fail('CIDR prefix must be an integer between 0 and 32.');
    }
    cidr = cidrOrMask;
  } else {
    const trimmed = cidrOrMask.trim().replace(/^\//, '');
    if (/^\d{1,2}$/.test(trimmed)) {
      const n = Number(trimmed);
      if (n < 0 || n > 32) return fail('CIDR prefix must be between /0 and /32.');
      cidr = n;
    } else {
      const converted = subnetMaskToCidr(trimmed);
      if (converted === null) return fail('Invalid subnet mask (must be contiguous network bits).');
      cidr = converted;
    }
  }

  const maskNum = cidr === 0 ? 0 : (0xffffffff << (32 - cidr)) >>> 0;
  const wildcardNum = (~maskNum) >>> 0;
  const netNum = (ipNum & maskNum) >>> 0;
  const bcastNum = (netNum | wildcardNum) >>> 0;
  const totalAddresses = Math.pow(2, 32 - cidr);
  const usableHosts = cidr === 32 ? 1 : cidr === 31 ? 2 : Math.max(0, totalAddresses - 2);
  const firstHost = cidr >= 31 ? uint32ToIpv4(netNum) : uint32ToIpv4((netNum + 1) >>> 0);
  const lastHost = cidr >= 31 ? uint32ToIpv4(bcastNum) : uint32ToIpv4((bcastNum - 1) >>> 0);

  const firstOctet = (ipNum >>> 24) & 255;
  const secondOctet = (ipNum >>> 16) & 255;
  const ipClass =
    firstOctet < 128 ? 'Class A' : firstOctet < 192 ? 'Class B' : firstOctet < 224 ? 'Class C' : firstOctet < 240 ? 'Class D (Multicast)' : 'Class E (Reserved)';

  let scope = 'Public / Routable';
  if (firstOctet === 10 || (firstOctet === 172 && secondOctet >= 16 && secondOctet <= 31) || (firstOctet === 192 && secondOctet === 168)) {
    scope = 'Private (RFC 1918)';
  } else if (firstOctet === 127) scope = 'Loopback (RFC 1122)';
  else if (firstOctet === 169 && secondOctet === 254) scope = 'Link-Local (RFC 3927)';
  else if (firstOctet === 100 && secondOctet >= 64 && secondOctet <= 127) scope = 'Carrier-Grade NAT (RFC 6598)';
  else if (firstOctet >= 224 && firstOctet <= 239) scope = 'Multicast';
  else if (firstOctet === 0) scope = 'Current / Unspecified Network';

  const toBinOctets = (n: number) =>
    [24, 16, 8, 0].map((sh) => ((n >>> sh) & 255).toString(2).padStart(8, '0')).join('.');

  return {
    ok: true,
    ip: uint32ToIpv4(ipNum),
    cidr,
    networkAddress: uint32ToIpv4(netNum),
    broadcastAddress: uint32ToIpv4(bcastNum),
    subnetMask: uint32ToIpv4(maskNum),
    wildcardMask: uint32ToIpv4(wildcardNum),
    firstHost,
    lastHost,
    totalAddresses,
    usableHosts,
    ipClass,
    scope,
    binaryIp: toBinOctets(ipNum),
    binaryMask: toBinOctets(maskNum),
  };
}

export function analyzeIpv6(input: string): Ipv6AnalysisResult {
  const fail = (error: string): Ipv6AnalysisResult => ({
    ok: false,
    error,
    expanded: '',
    compressed: '',
    prefixLength: 64,
    networkPrefix: '',
    classification: '',
  });
  const trimmed = input.trim().toLowerCase();
  if (!trimmed) return fail('Enter an IPv6 address.');
  const slashIdx = trimmed.indexOf('/');
  let addrPart = slashIdx >= 0 ? trimmed.slice(0, slashIdx) : trimmed;
  let prefixLength = 64;
  if (slashIdx >= 0) {
    const pStr = trimmed.slice(slashIdx + 1);
    if (!/^\d{1,3}$/.test(pStr)) return fail('Invalid IPv6 prefix length.');
    prefixLength = Number(pStr);
    if (prefixLength < 0 || prefixLength > 128) return fail('IPv6 prefix length must be between 0 and 128.');
  }

  // Handle optional embedded IPv4 tail (e.g. ::ffff:192.0.2.128)
  const lastColon = addrPart.lastIndexOf(':');
  if (lastColon >= 0 && addrPart.slice(lastColon + 1).includes('.')) {
    const v4 = parseIpv4ToUint32(addrPart.slice(lastColon + 1));
    if (v4 === null) return fail('Invalid embedded IPv4 tail inside IPv6 address.');
    const hi = ((v4 >>> 16) & 0xffff).toString(16);
    const lo = (v4 & 0xffff).toString(16);
    addrPart = `${addrPart.slice(0, lastColon)}:${hi}:${lo}`;
  }

  const dblParts = addrPart.split('::');
  if (dblParts.length > 2) return fail('IPv6 address can contain at most one "::" compression.');

  let hextets: string[];
  if (dblParts.length === 2) {
    const left = dblParts[0] ? dblParts[0].split(':') : [];
    const right = dblParts[1] ? dblParts[1].split(':') : [];
    const missing = 8 - left.length - right.length;
    if (missing < 1) return fail('Too many hextets for "::" compression.');
    hextets = [...left, ...Array(missing).fill('0'), ...right];
  } else {
    hextets = addrPart.split(':');
  }

  if (hextets.length !== 8 || hextets.some((h) => !/^[0-9a-f]{1,4}$/.test(h))) {
    return fail('Invalid IPv6 address format.');
  }

  const fullGroups = hextets.map((h) => h.padStart(4, '0'));
  const expanded = fullGroups.join(':');

  // RFC 5952 compression (longest run of >= 2 zero groups)
  const stripped = fullGroups.map((g) => g.replace(/^0+/, '') || '0');
  let bestStart = -1;
  let bestLen = 0;
  let curStart = -1;
  let curLen = 0;
  for (let i = 0; i < 8; i++) {
    if (stripped[i] === '0') {
      if (curStart === -1) { curStart = i; curLen = 1; }
      else curLen++;
      if (curLen > bestLen) { bestStart = curStart; bestLen = curLen; }
    } else {
      curStart = -1;
      curLen = 0;
    }
  }
  let compressed: string;
  if (bestLen >= 2) {
    const before = stripped.slice(0, bestStart).join(':');
    const after = stripped.slice(bestStart + bestLen).join(':');
    compressed = `${before}::${after}`;
  } else {
    compressed = stripped.join(':');
  }

  // Compute network prefix portion masked to prefixLength
  const bits = fullGroups.map((g) => parseInt(g, 16).toString(2).padStart(16, '0')).join('');
  const maskedBits = bits.slice(0, prefixLength).padEnd(128, '0');
  const netGroups: string[] = [];
  for (let i = 0; i < 128; i += 16) {
    netGroups.push(parseInt(maskedBits.slice(i, i + 16), 2).toString(16).padStart(4, '0'));
  }
  const networkPrefix = `${netGroups.join(':')}/${prefixLength}`;

  const firstVal = parseInt(fullGroups[0], 16);
  let classification = 'Reserved / Special IPv6';
  if (expanded === '0000:0000:0000:0000:0000:0000:0000:0001') classification = 'Loopback Address (::1)';
  else if (expanded === '0000:0000:0000:0000:0000:0000:0000:0000') classification = 'Unspecified Address (::)';
  else if (expanded.startsWith('0000:0000:0000:0000:0000:ffff:')) classification = 'IPv4-Mapped IPv6 (::ffff:0:0/96)';
  else if (expanded.startsWith('2001:0db8:')) classification = 'Documentation Prefix (2001:db8::/32)';
  else if ((firstVal & 0xffc0) === 0xfe80) classification = 'Link-Local Unicast (fe80::/10)';
  else if ((firstVal & 0xfe00) === 0xfc00) classification = 'Unique Local Address (fc00::/7)';
  else if ((firstVal & 0xff00) === 0xff00) classification = 'Multicast (ff00::/8)';
  else if ((firstVal & 0xe000) === 0x2000) classification = 'Global Unicast (2000::/3)';

  return {ok: true, expanded, compressed, prefixLength, networkPrefix, classification};
}

export function formatMacAddress(input: string): MacFormatResult {
  const cleaned = input.trim().replace(/[:\-.]/g, '');
  if (!/^[0-9a-fA-F]{12}$/.test(cleaned)) {
    return {
      ok: false,
      error: 'Enter 12 hexadecimal characters (e.g. AA:BB:CC:11:22:33 or aabb.cc11.2233).',
      bareUpper: '',
      colonUpper: '',
      hyphenUpper: '',
      dotLower: '',
      transmissionType: 'Unicast',
      administration: 'Universally Administered (OUI)',
    };
  }
  const upper = cleaned.toUpperCase();
  const lower = cleaned.toLowerCase();
  const pairs = upper.match(/.{2}/g)!;
  const firstByte = parseInt(pairs[0], 16);
  return {
    ok: true,
    bareUpper: upper,
    colonUpper: pairs.join(':'),
    hyphenUpper: pairs.join('-'),
    dotLower: lower.match(/.{4}/g)!.join('.'),
    transmissionType: (firstByte & 1) === 1 ? 'Multicast' : 'Unicast',
    administration: (firstByte & 2) === 2 ? 'Locally Administered' : 'Universally Administered (OUI)',
  };
}

export function calcTransferTime(
  sizeVal: number,
  sizeUnit: 'B' | 'KB' | 'MB' | 'GB' | 'TB' | 'KiB' | 'MiB' | 'GiB',
  speedVal: number,
  speedUnit: 'bps' | 'Kbps' | 'Mbps' | 'Gbps' | 'KB/s' | 'MB/s',
  efficiencyPct = 100
): {ok: boolean; error?: string; totalBits: number; effectiveBps: number; seconds: number; minutes: number; hours: number; formatted: string} {
  if (!Number.isFinite(sizeVal) || sizeVal < 0 || !Number.isFinite(speedVal) || speedVal <= 0 || !Number.isFinite(efficiencyPct) || efficiencyPct <= 0 || efficiencyPct > 100) {
    return {ok: false, error: 'Enter non-negative file size, positive network speed, and efficiency 1–100%.', totalBits: 0, effectiveBps: 0, seconds: 0, minutes: 0, hours: 0, formatted: ''};
  }
  const sizeMul: Record<string, number> = {
    B: 1,
    KB: 1e3,
    MB: 1e6,
    GB: 1e9,
    TB: 1e12,
    KiB: 1024,
    MiB: 1024 ** 2,
    GiB: 1024 ** 3,
  };
  const speedMul: Record<string, number> = {
    bps: 1,
    Kbps: 1e3,
    Mbps: 1e6,
    Gbps: 1e9,
    'KB/s': 8e3,
    'MB/s': 8e6,
  };
  const totalBits = sizeVal * sizeMul[sizeUnit] * 8;
  const effectiveBps = speedVal * speedMul[speedUnit] * (efficiencyPct / 100);
  const seconds = totalBits / effectiveBps;
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  return {
    ok: true,
    totalBits,
    effectiveBps,
    seconds,
    minutes: seconds / 60,
    hours: seconds / 3600,
    formatted: `${h}h ${m}m ${s}s`,
  };
}

export function calcBandwidthRequirements(input: {
  concurrentTransfers: number;
  transferTargetMbps: number;
  videoStreams: number;
  videoBitrateMbps: number;
  concurrentUsers: number;
  perUserMbps: number;
  overheadPct: number;
}): {
  ok: boolean;
  error?: string;
  transferMbps: number;
  streamingMbps: number;
  usersMbps: number;
  rawMbps: number;
  recommendedMbps: number;
  recommendedMBps: number;
} {
  const vals = Object.values(input);
  if (vals.some((v) => !Number.isFinite(v) || v < 0)) {
    return {ok: false, error: 'All quantities must be zero or positive.', transferMbps: 0, streamingMbps: 0, usersMbps: 0, rawMbps: 0, recommendedMbps: 0, recommendedMBps: 0};
  }
  const transferMbps = input.concurrentTransfers * input.transferTargetMbps;
  const streamingMbps = input.videoStreams * input.videoBitrateMbps;
  const usersMbps = input.concurrentUsers * input.perUserMbps;
  const rawMbps = transferMbps + streamingMbps + usersMbps;
  const recommendedMbps = rawMbps * (1 + input.overheadPct / 100);
  return {
    ok: true,
    transferMbps,
    streamingMbps,
    usersMbps,
    rawMbps,
    recommendedMbps,
    recommendedMBps: recommendedMbps / 8,
  };
}

export function generateIpv4Range(
  mode: 'range' | 'cidr',
  arg1: string,
  arg2: string,
  maxOutput = 512
): {ok: boolean; error?: string; totalCount: number; ips: string[]} {
  let start: number;
  let end: number;
  if (mode === 'range') {
    const s = parseIpv4ToUint32(arg1);
    const e = parseIpv4ToUint32(arg2);
    if (s === null || e === null) return {ok: false, error: 'Enter valid start and end IPv4 addresses.', totalCount: 0, ips: []};
    if (s > e) return {ok: false, error: 'Start IP must be less than or equal to End IP.', totalCount: 0, ips: []};
    start = s;
    end = e;
  } else {
    const sub = calcIpv4Subnet(arg1, arg2);
    if (!sub.ok) return {ok: false, error: sub.error, totalCount: 0, ips: []};
    start = parseIpv4ToUint32(sub.networkAddress)!;
    end = parseIpv4ToUint32(sub.broadcastAddress)!;
  }

  const totalCount = end - start + 1;
  if (totalCount > maxOutput) {
    return {
      ok: false,
      error: `Requested range contains ${totalCount.toLocaleString()} IPv4 addresses, which exceeds the safety limit of ${maxOutput}. Narrow the range or CIDR prefix.`,
      totalCount,
      ips: [],
    };
  }

  const ips: string[] = [];
  for (let cur = start; cur <= end; cur++) {
    ips.push(uint32ToIpv4(cur >>> 0));
  }
  return {ok: true, totalCount, ips};
}

export function explainIpv4ToIpv6(ipv4: string): {
  ok: boolean;
  error?: string;
  dottedMapped: string;
  hexMappedCompressed: string;
  hexMappedFull: string;
  explanation: string;
} {
  const ipNum = parseIpv4ToUint32(ipv4);
  if (ipNum === null) {
    return {
      ok: false,
      error: 'Enter a valid IPv4 address.',
      dottedMapped: '',
      hexMappedCompressed: '',
      hexMappedFull: '',
      explanation: '',
    };
  }
  const hi = ((ipNum >>> 16) & 0xffff).toString(16).padStart(4, '0');
  const lo = (ipNum & 0xffff).toString(16).padStart(4, '0');
  const canonicalV4 = uint32ToIpv4(ipNum);
  return {
    ok: true,
    dottedMapped: `::ffff:${canonicalV4}`,
    hexMappedCompressed: `::ffff:${hi.replace(/^0+/, '') || '0'}:${lo.replace(/^0+/, '') || '0'}`,
    hexMappedFull: `0000:0000:0000:0000:0000:ffff:${hi}:${lo}`,
    explanation:
      'IPv4 addresses cannot be automatically converted into native global IPv6 addresses without an ISP/network prefix allocation. "::ffff:0:0/96" is strictly the RFC 4291 IPv4-mapped IPv6 socket notation.',
  };
}

export function parseUserAgentBestEffort(ua: string): {
  browser: string;
  os: string;
  engine: string;
  deviceCategory: string;
  note: string;
} {
  const s = ua.trim();
  let browser = 'Unknown / Custom';
  const edg = s.match(/Edg\/([\d.]+)/i);
  const opr = s.match(/(?:OPR|Opera)\/([\d.]+)/i);
  const chr = s.match(/Chrome\/([\d.]+)/i);
  const ffx = s.match(/Firefox\/([\d.]+)/i);
  const saf = s.match(/Version\/([\d.]+).*Safari/i);
  if (edg) browser = `Microsoft Edge ${edg[1]}`;
  else if (opr) browser = `Opera ${opr[1]}`;
  else if (chr) browser = `Chromium / Chrome ${chr[1]}`;
  else if (ffx) browser = `Mozilla Firefox ${ffx[1]}`;
  else if (saf) browser = `Apple Safari ${saf[1]}`;
  else if (/curl|wget|postman|httpie/i.test(s)) browser = 'CLI / HTTP Client';

  const os = /Android\s*([\d.]*)/i.test(s)
    ? `Android ${s.match(/Android\s*([\d.]*)/i)?.[1] || ''}`.trim()
    : /iPhone|iPad|iPod/i.test(s)
      ? 'iOS / iPadOS'
      : /Windows NT 10\.0/i.test(s)
        ? 'Windows 10/11'
        : /Windows/i.test(s)
          ? 'Windows'
          : /Mac OS X/i.test(s)
            ? 'macOS'
            : /Linux/i.test(s)
              ? 'Linux'
              : 'Unknown OS';

  const engine = /Gecko\/\d+.*Firefox/i.test(s)
    ? 'Gecko'
    : /AppleWebKit/i.test(s)
      ? /Chrome|Edg/i.test(s) ? 'Blink (WebKit-derived)' : 'WebKit'
      : 'Unknown Engine';

  const deviceCategory = /bot|crawler|spider|curl|wget/i.test(s)
    ? 'Automated / Bot / CLI'
    : /iPad|Tablet/i.test(s) || (/Android/i.test(s) && !/Mobile/i.test(s))
      ? 'Tablet (best-effort hint)'
      : /Mobile|iPhone|Android/i.test(s)
        ? 'Mobile (best-effort hint)'
        : 'Desktop / Laptop (best-effort hint)';

  return {
    browser,
    os,
    engine,
    deviceCategory,
    note: 'Best-effort heuristic only: User-Agent strings are client-supplied and may be frozen or spoofed.',
  };
}

export function inspectUrlEncoding(rawInput: string): {
  rawInput: string;
  encodedComponent: string;
  encodedFullUri: string;
  decodedForm: string;
  hasInvalidEscapes: boolean;
  invalidEscapes: string[];
  queryParameters: Array<{key: string; value: string}>;
} {
  const raw = rawInput;
  const invalidEscapes: string[] = [];
  for (let i = 0; i < raw.length; i++) {
    if (raw[i] === '%') {
      const hex = raw.slice(i + 1, i + 3);
      if (!/^[0-9a-fA-F]{2}$/.test(hex)) {
        invalidEscapes.push(`At index ${i}: "${raw.slice(i, i + 3)}"`);
      }
    }
  }

  let decodedForm = '';
  if (invalidEscapes.length === 0) {
    try {
      decodedForm = decodeURIComponent(raw);
    } catch {
      invalidEscapes.push('Contains malformed UTF-8 byte sequence in percent-encoding.');
      decodedForm = raw;
    }
  } else {
    decodedForm = 'Cannot fully decode due to invalid %XX escape sequences.';
  }

  const encodedComponent = encodeURIComponent(raw);
  let encodedFullUri = '';
  try {
    encodedFullUri = encodeURI(raw);
  } catch {
    encodedFullUri = encodedComponent;
  }

  const queryParameters: Array<{key: string; value: string}> = [];
  const qIndex = raw.indexOf('?');
  const querySlice = qIndex >= 0 ? raw.slice(qIndex + 1).split('#')[0] : raw.includes('=') && !raw.includes('://') ? raw : '';
  if (querySlice) {
    try {
      const sp = new URLSearchParams(querySlice);
      sp.forEach((value, key) => queryParameters.push({key, value}));
    } catch {
      // Skip malformed query parsing
    }
  }

  return {
    rawInput: raw,
    encodedComponent,
    encodedFullUri,
    decodedForm,
    hasInvalidEscapes: invalidEscapes.length > 0,
    invalidEscapes,
    queryParameters,
  };
}

export function evaluateSpfCandidates(txtRecords: string[]): {
  spfRecords: string[];
  warnings: string[];
} {
  const cleaned = txtRecords.map((r) => r.replace(/^"|"$/g, '').trim());
  const spfRecords = cleaned.filter((r) => /^v=spf1(\s|$)/i.test(r));
  const warnings: string[] = [];
  if (spfRecords.length === 0) {
    warnings.push('No v=spf1 TXT record found on apex domain.');
  } else if (spfRecords.length > 1) {
    warnings.push('Multiple v=spf1 TXT records detected; RFC 7208 specifies at most one SPF record.');
  }
  for (const spf of spfRecords) {
    if (/\+all\b/i.test(spf)) warnings.push('Record uses "+all", which permits any host worldwide to spoof email.');
    if (!/[-~?+]all\b/i.test(spf) && !/\bredirect=/i.test(spf)) {
      warnings.push('Record does not end with an explicit "-all" or "~all" policy mechanism.');
    }
    const lookupTerms = spf.match(/\b(include:|a\b|mx\b|ptr\b|exists:|redirect=)/gi) || [];
    if (lookupTerms.length > 10) {
      warnings.push(`SPF mechanism references ${lookupTerms.length} DNS-lookup terms (RFC 7208 limit is 10).`);
    }
  }
  return {spfRecords, warnings};
}
