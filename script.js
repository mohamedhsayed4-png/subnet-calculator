const ipInput = document.getElementById("ipInput");
const ipError = document.getElementById("ipError");
const cidrSelect = document.getElementById("cidrSelect");
const maskSelect = document.getElementById("maskSelect");
const cidrSlider = document.getElementById("cidrSlider");
const sliderVal = document.getElementById("sliderVal");
const ipTypeBadge = document.getElementById("ipTypeBadge");
const resultsGrid = document.getElementById("resultsGrid");
const octetsGrid = document.getElementById("octetsGrid");
const splitSelect = document.getElementById("splitSelect");
const splitterBar = document.getElementById("splitterBar");
const subnetsBody = document.getElementById("subnetsBody");

// تحويل CIDR إلى قناع 32-bit
function getMaskNum(cidr) {
  if (cidr === 0) return 0;
  return (~0 << (32 - cidr)) >>> 0;
}

// تحويل رقم 32-bit إلى صيغة IP
function numToIp(num) {
  return [
    (num >>> 24) & 255,
    (num >>> 16) & 255,
    (num >>> 8) & 255,
    num & 255
  ].join(".");
}

// تحويل نص IP إلى رقم 32-bit
function ipToNum(ip) {
  const parts = ip.trim().split(".");
  return (
    ((+parts[0] << 24) |
      (+parts[1] << 16) |
      (+parts[2] << 8) |
      +parts[3]) >>>
    0
  );
}

// التحقق من صحة عنوان IPv4
function checkIp(ip) {
  const parts = ip.trim().split(".");
  if (parts.length !== 4) return false;
  for (let i = 0; i < 4; i++) {
    if (!/^\d+$/.test(parts[i])) return false;
    const n = Number(parts[i]);
    if (n < 0 || n > 255) return false;
  }
  return true;
}

// تحديد نوع العنوان والفئة
function getIpInfo(ipNum) {
  const o1 = (ipNum >>> 24) & 255;
  const o2 = (ipNum >>> 16) & 255;

  let ipClass = "Class E";
  if (o1 >= 1 && o1 <= 126) ipClass = "Class A";
  else if (o1 === 127) ipClass = "Loopback";
  else if (o1 >= 128 && o1 <= 191) ipClass = "Class B";
  else if (o1 >= 192 && o1 <= 223) ipClass = "Class C";
  else if (o1 >= 224 && o1 <= 239) ipClass = "Class D";

  const isPrivate =
    o1 === 10 ||
    (o1 === 172 && o2 >= 16 && o2 <= 31) ||
    (o1 === 192 && o2 === 168);

  return {
    ipClass,
    typeLabel: isPrivate ? "Private IP" : "Public IP",
    typeClass: isPrivate ? "badge-private" : "badge-public"
  };
}

// ملء قوائم CIDR و Subnet Mask
function setupControls() {
  for (let c = 0; c <= 32; c++) {
    const maskText = numToIp(getMaskNum(c));

    const opt1 = document.createElement("option");
    opt1.value = c;
    opt1.textContent = "/" + c;
    cidrSelect.appendChild(opt1);

    const opt2 = document.createElement("option");
    opt2.value = c;
    opt2.textContent = maskText + " (/" + c + ")";
    maskSelect.appendChild(opt2);
  }
  cidrSelect.value = "24";
  maskSelect.value = "24";
}

// نسخ قيمة الكارت
function copyText(text, btn) {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).catch(() => {});
  }
  const oldText = btn.textContent;
  btn.textContent = "تم النسخ";
  setTimeout(() => {
    btn.textContent = oldText;
  }, 1000);
}

// رسم خريطة الـ 32 بت
function drawBinaryMap(ipNum, baseCidr, splitCidr) {
  octetsGrid.innerHTML = "";
  const binStr = ipNum.toString(2).padStart(32, "0");
  const cutAt = Math.max(baseCidr, splitCidr);

  for (let oct = 0; oct < 4; oct++) {
    const start = oct * 8;
    const octVal = (ipNum >>> (24 - start)) & 255;
    const octBin = octVal.toString(2).padStart(8, "0");

    const box = document.createElement("div");
    box.className = "octet-box";

    const header = document.createElement("div");
    header.className = "octet-header";
    header.innerHTML =
      "<span>Octet " + (oct + 1) + ": " + octVal + "</span><span>" + octBin + "</span>";
    box.appendChild(header);

    const row = document.createElement("div");
    row.className = "bits-row";

    for (let b = 0; b < 8; b++) {
      const idx = start + b;
      const cell = document.createElement("div");

      let typeClass = "bit-host";
      if (idx < baseCidr) typeClass = "bit-net";
      else if (idx < cutAt) typeClass = "bit-subnet";

      cell.className = "bit-cell " + typeClass;
      if (idx === baseCidr - 1 && baseCidr < 32) {
        cell.classList.add("bit-cut");
      }
      cell.textContent = binStr[idx];
      row.appendChild(cell);
    }

    box.appendChild(row);
    octetsGrid.appendChild(box);
  }
}

// تحديث قائمة التقسيم عند تغيير الـ CIDR فقط
function updateSplitMenu(baseCidr) {
  const prevVal = Number(splitSelect.value);
  splitSelect.innerHTML = "";

  if (baseCidr >= 30) {
    const opt = document.createElement("option");
    opt.value = baseCidr;
    opt.textContent = "لا يوجد تقسيم إضافي (/" + baseCidr + ")";
    splitSelect.appendChild(opt);
    splitSelect.value = String(baseCidr);
    return;
  }

  const maxCidr = Math.min(30, baseCidr + 8);
  for (let target = baseCidr; target <= maxCidr; target++) {
    const count = 2 ** (target - baseCidr);
    const opt = document.createElement("option");
    opt.value = target;
    opt.textContent =
      count === 1
        ? "بدون تقسيم (/" + target + ")"
        : count + " شبكات فرعية (/" + target + ")";
    splitSelect.appendChild(opt);
  }

  if (prevVal >= baseCidr && prevVal <= maxCidr) {
    splitSelect.value = String(prevVal);
  } else {
    splitSelect.value = String(Math.min(baseCidr + 2, maxCidr));
  }
}

// رسم شريط وجدول الشبكات الفرعية
function drawSubnets(netNum, baseCidr) {
  const targetCidr = Math.max(baseCidr, Number(splitSelect.value) || baseCidr);
  const subCount = 2 ** (targetCidr - baseCidr);
  const blockSize = 2 ** (32 - targetCidr);

  splitterBar.innerHTML = "";
  const colors = ["#38bdf8", "#22c55e", "#f59e0b", "#a78bfa", "#f472b6", "#34d399"];
  const bars = Math.min(subCount, 16);

  for (let i = 0; i < bars; i++) {
    const seg = document.createElement("div");
    seg.className = "split-segment";
    seg.style.width = 100 / bars + "%";
    seg.style.backgroundColor = colors[i % colors.length];
    seg.textContent = subCount <= 8 ? "#" + (i + 1) : "";
    splitterBar.appendChild(seg);
  }

  const frag = document.createDocumentFragment();
  for (let i = 0; i < subCount; i++) {
    const sNet = (netNum + i * blockSize) >>> 0;
    const sBcast = (sNet + blockSize - 1) >>> 0;
    const firstIp = targetCidr >= 31 ? numToIp(sNet) : numToIp((sNet + 1) >>> 0);
    const lastIp = targetCidr >= 31 ? numToIp(sBcast) : numToIp((sBcast - 1) >>> 0);
    const usable =
      targetCidr === 32 ? 1 : targetCidr === 31 ? 2 : Math.max(0, blockSize - 2);

    const tr = document.createElement("tr");
    tr.innerHTML =
      "<td>" + (i + 1) + "</td>" +
      "<td>" + numToIp(sNet) + "/" + targetCidr + "</td>" +
      "<td>" + firstIp + " - " + lastIp + "</td>" +
      "<td>" + numToIp(sBcast) + "</td>" +
      "<td>" + usable.toLocaleString() + "</td>";
    frag.appendChild(tr);
  }

  subnetsBody.innerHTML = "";
  subnetsBody.appendChild(frag);
}

// حساب وتحديث كل العناصر
function updateSubnet(refreshMenu = false) {
  const rawIp = ipInput.value;
  if (!checkIp(rawIp)) {
    ipInput.classList.add("invalid");
    ipError.textContent = "عنوان IP غير صحيح (مثال: 192.168.1.10)";
    return;
  }

  ipInput.classList.remove("invalid");
  ipError.textContent = "";

  const ipNum = ipToNum(rawIp);
  const cidr = Number(cidrSelect.value);
  const maskNum = getMaskNum(cidr);
  const wildcardNum = (~maskNum) >>> 0;
  const netNum = (ipNum & maskNum) >>> 0;
  const bcastNum = (netNum | wildcardNum) >>> 0;

  const totalIps = 2 ** (32 - cidr);
  const usableIps =
    cidr === 32 ? 1 : cidr === 31 ? 2 : Math.max(0, totalIps - 2);

  let hostRange = "لا يوجد";
  if (cidr === 32) hostRange = numToIp(netNum);
  else if (cidr === 31) hostRange = numToIp(netNum) + " - " + numToIp(bcastNum);
  else hostRange = numToIp((netNum + 1) >>> 0) + " - " + numToIp((bcastNum - 1) >>> 0);

  const info = getIpInfo(ipNum);
  ipTypeBadge.textContent = info.typeLabel;
  ipTypeBadge.className = "ip-type-badge " + info.typeClass;

  if (refreshMenu) {
    updateSplitMenu(cidr);
  }

  const targetCidr = Number(splitSelect.value) || cidr;

  const cards = [
    { label: "Network ID", val: numToIp(netNum) + "/" + cidr },
    { label: "Subnet Mask", val: numToIp(maskNum) },
    { label: "Wildcard Mask", val: numToIp(wildcardNum) },
    { label: "Broadcast Address", val: numToIp(bcastNum) },
    { label: "Usable Host Range", val: hostRange },
    { label: "Usable / Total Hosts", val: usableIps.toLocaleString() + " / " + totalIps.toLocaleString() },
    { label: "IP Class", val: info.ipClass }
  ];

  resultsGrid.innerHTML = "";
  for (let i = 0; i < cards.length; i++) {
    const item = cards[i];
    const box = document.createElement("div");
    box.className = "result-box";

    const content = document.createElement("div");
    content.className = "result-content";
    content.innerHTML =
      '<div class="result-label">' + item.label + "</div>" +
      '<div class="result-value">' + item.val + "</div>";

    const btn = document.createElement("button");
    btn.className = "copy-btn";
    btn.type = "button";
    btn.textContent = "نسخ";
    btn.addEventListener("click", () => copyText(item.val, btn));

    box.appendChild(content);
    box.appendChild(btn);
    resultsGrid.appendChild(box);
  }

  drawBinaryMap(ipNum, cidr, targetCidr);
  drawSubnets(netNum, cidr);
}

function syncCidr(val) {
  cidrSelect.value = String(val);
  maskSelect.value = String(val);
  cidrSlider.value = String(val);
  sliderVal.textContent = "/" + val;
  updateSubnet(true);
}

ipInput.addEventListener("input", () => updateSubnet(false));
cidrSelect.addEventListener("change", (e) => syncCidr(e.target.value));
maskSelect.addEventListener("change", (e) => syncCidr(e.target.value));
cidrSlider.addEventListener("input", (e) => syncCidr(e.target.value));

splitSelect.addEventListener("change", () => {
  if (!checkIp(ipInput.value)) return;
  const ipNum = ipToNum(ipInput.value);
  const cidr = Number(cidrSelect.value);
  const netNum = (ipNum & getMaskNum(cidr)) >>> 0;
  const targetCidr = Number(splitSelect.value) || cidr;
  drawBinaryMap(ipNum, cidr, targetCidr);
  drawSubnets(netNum, cidr);
});

setupControls();
updateSubnet(true);