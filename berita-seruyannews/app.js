const ACCESS_TOKEN = "202627";
const SESSION_KEY = "seruyannews_report_auth";
const BASE_API = "https://www.seruyannews.com/wp-json/wp/v2";

let fetchedPosts = [];
let currentRows = [];
let filtersInitialized = false;
let allTags = [];

const selectedIncludeTags = new Set();
const selectedExcludeTags = new Set();

// Elemen Auth
const authGate = document.getElementById("authGate");
const appContent = document.getElementById("appContent");
const tokenForm = document.getElementById("tokenForm");
const tokenInput = document.getElementById("tokenInput");
const authError = document.getElementById("authError");
const btnLogout = document.getElementById("btnLogout");

// Elemen Filter Utama
const catSelect = document.getElementById("catSelect");
const topicSelect = document.getElementById("topicSelect");
const afterDate = document.getElementById("afterDate");
const beforeDate = document.getElementById("beforeDate");
const dateFormatSelect = document.getElementById("dateFormatSelect");
const customDateFormatInput = document.getElementById("customDateFormatInput");

// Elemen Multi-Tag Include & Exclude
const includeTagSearch = document.getElementById("includeTagSearch");
const includeSelectedChips = document.getElementById("includeSelectedChips");
const includeTagList = document.getElementById("includeTagList");

const excludeTagSearch = document.getElementById("excludeTagSearch");
const excludeSelectedChips = document.getElementById("excludeSelectedChips");
const excludeTagList = document.getElementById("excludeTagList");

// Elemen Aksi & Tabel
const btnFetch = document.getElementById("btnFetch");
const btnExport = document.getElementById("btnExport");
const resultBody = document.getElementById("resultBody");
const statusText = document.getElementById("statusText");

const MONTHS_LONG_ID = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember"
];

const MONTHS_SHORT_ID = [
  "Jan", "Feb", "Mar", "Apr", "Mei", "Jun",
  "Jul", "Agt", "Sep", "Okt", "Nov", "Des"
];

const DAYS_LONG_ID = [
  "Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"
];

function pad2(num) {
  return String(num).padStart(2, "0");
}

function getActiveDatePattern() {
  if (dateFormatSelect.value === "custom") {
    return customDateFormatInput.value.trim() || "DD MMMM YYYY";
  }
  return dateFormatSelect.value;
}

function formatTanggalCustom(isoStr, pattern) {
  if (!isoStr) return "";
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return isoStr;

  const tokens = {
    YYYY: String(d.getFullYear()),
    YY: String(d.getFullYear()).slice(-2),
    MMMM: MONTHS_LONG_ID[d.getMonth()],
    MMM: MONTHS_SHORT_ID[d.getMonth()],
    MM: pad2(d.getMonth() + 1),
    M: String(d.getMonth() + 1),
    dddd: DAYS_LONG_ID[d.getDay()],
    DD: pad2(d.getDate()),
    D: String(d.getDate()),
    HH: pad2(d.getHours()),
    H: String(d.getHours()),
    mm: pad2(d.getMinutes()),
    m: String(d.getMinutes()),
    ss: pad2(d.getSeconds())
  };

  const regex = new RegExp(
    Object.keys(tokens)
      .sort((a, b) => b.length - a.length)
      .join("|"),
    "g"
  );

  return pattern.replace(regex, (match) => tokens[match] ?? match);
}

function formatInputDateDisplay(yyyyMmDd) {
  if (!yyyyMmDd) return "";
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  if (!y || !m || !d) return yyyyMmDd;
  return `${pad2(d)} ${MONTHS_LONG_ID[m - 1] || ""} ${y}`.trim();
}

function getSelectedLabel(selectEl) {
  const opt = selectEl.options[selectEl.selectedIndex];
  if (!opt || !opt.value) return "Semua";
  return opt.textContent.replace(/\s*\(\d+\)\s*$/, "").trim();
}

function getTagNamesByIds(idSet) {
  if (!idSet.size) return "-";
  const tagMap = new Map(allTags.map((t) => [String(t.id), t.cleanName]));
  return [...idSet].map((id) => tagMap.get(String(id)) || `ID ${id}`).join(", ");
}

function buildFilterSummary() {
  const topikText = getSelectedLabel(topicSelect);
  const kategoriText = getSelectedLabel(catSelect);
  const includeText = getTagNamesByIds(selectedIncludeTags);
  const excludeText = getTagNamesByIds(selectedExcludeTags);

  let rentangText = "Semua Tanggal";
  if (afterDate.value && beforeDate.value) {
    rentangText = `${formatInputDateDisplay(afterDate.value)} s.d. ${formatInputDateDisplay(beforeDate.value)}`;
  } else if (afterDate.value) {
    rentangText = `Mulai ${formatInputDateDisplay(afterDate.value)}`;
  } else if (beforeDate.value) {
    rentangText = `Sampai ${formatInputDateDisplay(beforeDate.value)}`;
  }

  const headlineParts = ["Rekap Berita SeruyanNews"];
  if (topicSelect.value) headlineParts.push(`Topik: ${topikText}`);
  if (catSelect.value) headlineParts.push(`Kategori: ${kategoriText}`);
  if (selectedIncludeTags.size > 0) headlineParts.push(`Tag: ${includeText}`);
  if (selectedExcludeTags.size > 0) headlineParts.push(`Kecuali Tag: ${excludeText}`);

  return {
    headline: headlineParts.join(" — "),
    topikText,
    kategoriText,
    includeText,
    excludeText,
    rentangText,
    dicetakPada: formatTanggalCustom(new Date().toISOString(), "DD MMMM YYYY, HH.mm")
  };
}

function rebuildRowsFromPosts() {
  const pattern = getActiveDatePattern();
  currentRows = fetchedPosts.map((post, idx) => ({
    no: idx + 1,
    tanggalTayang: formatTanggalCustom(post.date, pattern),
    judulBerita: decodeHtml(post.title?.rendered || ""),
    linkBerita: post.link || ""
  }));
  renderTable();
}

dateFormatSelect.addEventListener("change", () => {
  customDateFormatInput.hidden = dateFormatSelect.value !== "custom";
  if (fetchedPosts.length > 0) {
    rebuildRowsFromPosts();
  }
});

customDateFormatInput.addEventListener("input", () => {
  if (dateFormatSelect.value === "custom" && fetchedPosts.length > 0) {
    rebuildRowsFromPosts();
  }
});

function unlockApp() {
  authGate.hidden = true;
  appContent.hidden = false;
  authError.hidden = true;
  tokenInput.value = "";

  if (!filtersInitialized) {
    filtersInitialized = true;
    initFilters();
  }
}

function lockApp() {
  sessionStorage.removeItem(SESSION_KEY);
  appContent.hidden = true;
  authGate.hidden = false;
  tokenInput.focus();
}

tokenForm.addEventListener("submit", (e) => {
  e.preventDefault();
  const entered = tokenInput.value.trim();

  if (entered === ACCESS_TOKEN) {
    sessionStorage.setItem(SESSION_KEY, "1");
    unlockApp();
  } else {
    authError.hidden = false;
    tokenInput.select();
  }
});

btnLogout.addEventListener("click", lockApp);

function decodeHtml(html) {
  const txt = document.createElement("textarea");
  txt.innerHTML = html || "";
  return txt.value;
}

async function fetchAllItems(endpoint) {
  let page = 1;
  let totalPages = 1;
  const items = [];

  while (page <= totalPages) {
    const res = await fetch(`${BASE_API}/${endpoint}?per_page=100&page=${page}`);
    if (!res.ok) throw new Error(`Gagal memuat ${endpoint} (${res.status})`);
    totalPages = parseInt(res.headers.get("X-WP-TotalPages") || "1", 10);
    const data = await res.json();
    items.push(...data);
    page++;
  }

  return items.map((item) => ({
    ...item,
    cleanName: decodeHtml(item.name || "")
  }));
}

function populateSelect(selectEl, items, defaultLabel) {
  selectEl.innerHTML = "";
  const defOpt = document.createElement("option");
  defOpt.value = "";
  defOpt.textContent = defaultLabel;
  selectEl.appendChild(defOpt);

  const sorted = [...items].sort((a, b) => a.cleanName.localeCompare(b.cleanName, "id"));
  for (const item of sorted) {
    const opt = document.createElement("option");
    opt.value = String(item.id);
    opt.textContent = `${item.cleanName} (${item.count ?? 0})`;
    selectEl.appendChild(opt);
  }
}

function renderChips(container, selectedSet, isExclude) {
  if (selectedSet.size === 0) {
    container.innerHTML = "";
    return;
  }

  const tagMap = new Map(allTags.map((t) => [String(t.id), t.cleanName]));
  container.innerHTML = [...selectedSet]
    .map((id) => {
      const name = tagMap.get(String(id)) || `ID ${id}`;
      return `
        <span class="chip ${isExclude ? "exclude" : ""}">
          ${name}
          <button type="button" title="Hapus" data-remove-id="${id}" data-mode="${isExclude ? "exclude" : "include"}">&times;</button>
        </span>
      `;
    })
    .join("");
}

function renderTagOptions(listEl, searchValue, selectedSet, mode) {
  const q = (searchValue || "").trim().toLowerCase();
  const filtered = allTags.filter((t) => !q || t.cleanName.toLowerCase().includes(q));

  if (filtered.length === 0) {
    listEl.innerHTML = `<div class="tag-empty">Tag tidak ditemukan.</div>`;
    return;
  }

  listEl.innerHTML = filtered
    .map((tag) => {
      const idStr = String(tag.id);
      const checked = selectedSet.has(idStr) ? "checked" : "";
      return `
        <label class="tag-option">
          <span class="tag-option-left">
            <input type="checkbox" value="${idStr}" data-mode="${mode}" ${checked} />
            <span>${tag.cleanName}</span>
          </span>
          <span class="tag-count">${tag.count ?? 0}</span>
        </label>
      `;
    })
    .join("");
}

function refreshTagUI(mode) {
  if (mode === "include") {
    renderChips(includeSelectedChips, selectedIncludeTags, false);
    renderTagOptions(includeTagList, includeTagSearch.value, selectedIncludeTags, "include");
  } else {
    renderChips(excludeSelectedChips, selectedExcludeTags, true);
    renderTagOptions(excludeTagList, excludeTagSearch.value, selectedExcludeTags, "exclude");
  }
}

async function initFilters() {
  statusText.textContent = "Memuat kategori, topik, dan tag...";
  try {
    const [categories, topics, tags] = await Promise.all([
      fetchAllItems("categories"),
      fetchAllItems("newstopic").catch(() => []),
      fetchAllItems("tags")
    ]);

    populateSelect(catSelect, categories, "-- Semua Kategori --");

    if (topics.length > 0) {
      populateSelect(topicSelect, topics, "-- Semua Topik --");
      if ([...topicSelect.options].some((o) => o.value === "1122")) {
        topicSelect.value = "1122";
      }
    }

    allTags = [...tags].sort((a, b) => a.cleanName.localeCompare(b.cleanName, "id"));
    refreshTagUI("include");
    refreshTagUI("exclude");

    statusText.textContent = `Siap (${allTags.length} tag dimuat).`;
  } catch (err) {
    statusText.textContent = `Gagal memuat filter: ${err.message}`;
    includeTagList.innerHTML = `<div class="tag-empty">Gagal memuat tag.</div>`;
    excludeTagList.innerHTML = `<div class="tag-empty">Gagal memuat tag.</div>`;
  }
}

includeTagSearch.addEventListener("input", () => refreshTagUI("include"));
excludeTagSearch.addEventListener("input", () => refreshTagUI("exclude"));

function handleTagCheckboxChange(e) {
  const cb = e.target.closest('input[type="checkbox"][data-mode]');
  if (!cb) return;
  const mode = cb.dataset.mode;
  const idStr = cb.value;
  const targetSet = mode === "include" ? selectedIncludeTags : selectedExcludeTags;

  if (cb.checked) {
    targetSet.add(idStr);
  } else {
    targetSet.delete(idStr);
  }
  refreshTagUI(mode);
}

includeTagList.addEventListener("change", handleTagCheckboxChange);
excludeTagList.addEventListener("change", handleTagCheckboxChange);

function handleChipRemove(e) {
  const btn = e.target.closest("button[data-remove-id]");
  if (!btn) return;
  const mode = btn.dataset.mode;
  const idStr = btn.dataset.removeId;
  const targetSet = mode === "include" ? selectedIncludeTags : selectedExcludeTags;
  targetSet.delete(idStr);
  refreshTagUI(mode);
}

includeSelectedChips.addEventListener("click", handleChipRemove);
excludeSelectedChips.addEventListener("click", handleChipRemove);

document.querySelectorAll("button[data-clear]").forEach((btn) => {
  btn.addEventListener("click", () => {
    const mode = btn.dataset.clear;
    if (mode === "include") {
      selectedIncludeTags.clear();
      includeTagSearch.value = "";
    } else {
      selectedExcludeTags.clear();
      excludeTagSearch.value = "";
    }
    refreshTagUI(mode);
  });
});

async function fetchPosts() {
  btnFetch.disabled = true;
  btnExport.disabled = true;
  fetchedPosts = [];
  currentRows = [];
  resultBody.innerHTML = `<tr><td colspan="4" class="empty">Sedang mengambil data...</td></tr>`;

  try {
    const params = new URLSearchParams({
      per_page: "100",
      page: "1",
      _fields: "id,date,title,link"
    });

    if (catSelect.value) params.set("categories", catSelect.value);
    if (topicSelect.value) params.set("newstopic", topicSelect.value);
    if (selectedIncludeTags.size > 0) {
      params.set("tags", [...selectedIncludeTags].join(","));
    }
    if (selectedExcludeTags.size > 0) {
      params.set("tags_exclude", [...selectedExcludeTags].join(","));
    }
    if (afterDate.value) params.set("after", `${afterDate.value}T00:00:00`);
    if (beforeDate.value) params.set("before", `${beforeDate.value}T23:59:59`);

    let page = 1;
    let totalPages = 1;
    const allPosts = [];

    while (page <= totalPages) {
      params.set("page", String(page));
      statusText.textContent = `Mengambil halaman ${page}...`;
      const res = await fetch(`${BASE_API}/posts?${params.toString()}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.message || `HTTP ${res.status}`);
      }
      totalPages = parseInt(res.headers.get("X-WP-TotalPages") || "1", 10);
      statusText.textContent = `Mengambil halaman ${page} dari ${totalPages}...`;
      const batch = await res.json();
      allPosts.push(...batch);
      page++;
    }

    fetchedPosts = allPosts;
    rebuildRowsFromPosts();
  } catch (err) {
    resultBody.innerHTML = `<tr><td colspan="4" class="empty">Error: ${err.message}</td></tr>`;
    statusText.textContent = "Gagal mengambil data.";
  } finally {
    btnFetch.disabled = false;
  }
}

function renderTable() {
  if (currentRows.length === 0) {
    resultBody.innerHTML = `<tr><td colspan="4" class="empty">Tidak ada berita yang cocok dengan filter.</td></tr>`;
    statusText.textContent = "0 berita ditemukan.";
    btnExport.disabled = true;
    return;
  }

  resultBody.innerHTML = currentRows
    .map(
      (row) => `
      <tr>
        <td>${row.no}</td>
        <td>${row.tanggalTayang}</td>
        <td>${row.judulBerita}</td>
        <td><a href="${row.linkBerita}" target="_blank" rel="noopener">${row.linkBerita}</a></td>
      </tr>
    `
    )
    .join("");

  statusText.textContent = `Total: ${currentRows.length} berita siap diunduh.`;
  btnExport.disabled = false;
}

async function exportToExcel() {
  if (!currentRows.length) return;
  btnExport.disabled = true;
  statusText.textContent = "Menyiapkan file Excel...";

  try {
    const summary = buildFilterSummary();
    const workbook = new ExcelJS.Workbook();
    workbook.creator = "SeruyanNews Report Tool";
    workbook.created = new Date();

    const sheet = workbook.addWorksheet("Laporan Berita", {
      views: [{ showGridLines: true }]
    });

    // Atur lebar kolom
    sheet.columns = [
      { key: "no", width: 7 },
      { key: "tanggal", width: 25 },
      { key: "judul", width: 62 },
      { key: "link", width: 58 }
    ];

    // Baris 1: Judul Utama Laporan
    sheet.mergeCells("A1:D1");
    const titleCell = sheet.getCell("A1");
    titleCell.value = summary.headline;
    titleCell.font = { name: "Calibri", size: 13, bold: true, color: { argb: "FFFFFFFF" } };
    titleCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0F766E" } };
    titleCell.alignment = { vertical: "middle", horizontal: "left", indent: 1 };
    sheet.getRow(1).height = 28;

    // Baris 2-6: Informasi Detail Filter & Rentang Tanggal
    const metaRows = [
      ["Topik Berita", summary.topikText],
      ["Kategori", summary.kategoriText],
      ["Filter Tag", summary.includeText],
      ["Tag Dikecualikan", summary.excludeText],
      ["Rentang Tanggal", summary.rentangText],
      ["Jumlah Berita", `${currentRows.length} berita`],
      ["Tanggal Cetak", summary.dicetakPada]
    ];

    const thinBorder = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } }
    };

    metaRows.forEach(([label, val], idx) => {
      const rowNum = idx + 2;
      const row = sheet.getRow(rowNum);
      row.height = 20;

      const labelCell = row.getCell(1);
      labelCell.value = label;
      labelCell.font = { name: "Calibri", size: 10, bold: true, color: { argb: "FF1E293B" } };
      labelCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFF1F5F9" } };
      labelCell.alignment = { vertical: "middle", horizontal: "left" };
      labelCell.border = thinBorder;

      sheet.mergeCells(`B${rowNum}:D${rowNum}`);
      const valCell = row.getCell(2);
      valCell.value = val;
      valCell.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      valCell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } };
      valCell.alignment = { vertical: "middle", horizontal: "left" };
      valCell.border = thinBorder;
      row.getCell(3).border = thinBorder;
      row.getCell(4).border = thinBorder;
    });

    // Baris kosong pemisah
    const spacerRowNum = metaRows.length + 2;
    sheet.getRow(spacerRowNum).height = 12;

    // Header Tabel Data
    const tableHeaderRowNum = spacerRowNum + 1;
    const headerRow = sheet.getRow(tableHeaderRowNum);
    headerRow.height = 24;
    const headers = ["No", "Tanggal Tayang", "Judul Berita", "Link Berita"];

    headers.forEach((hText, colIdx) => {
      const cell = headerRow.getCell(colIdx + 1);
      cell.value = hText;
      cell.font = { name: "Calibri", size: 11, bold: true, color: { argb: "FFFFFFFF" } };
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1E293B" } };
      cell.alignment = {
        vertical: "middle",
        horizontal: colIdx === 0 ? "center" : "left",
        wrapText: true
      };
      cell.border = thinBorder;
    });

    // Isi Data Berita
    currentRows.forEach((item, index) => {
      const rNum = tableHeaderRowNum + 1 + index;
      const row = sheet.getRow(rNum);
      const isEven = index % 2 === 1;
      const zebraFill = isEven
        ? { type: "pattern", pattern: "solid", fgColor: { argb: "FFF8FAFC" } }
        : { type: "pattern", pattern: "solid", fgColor: { argb: "FFFFFFFF" } };

      const cNo = row.getCell(1);
      cNo.value = item.no;
      cNo.alignment = { vertical: "top", horizontal: "center" };
      cNo.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      cNo.fill = zebraFill;
      cNo.border = thinBorder;

      const cTgl = row.getCell(2);
      cTgl.value = item.tanggalTayang;
      cTgl.alignment = { vertical: "top", horizontal: "left", wrapText: true };
      cTgl.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      cTgl.fill = zebraFill;
      cTgl.border = thinBorder;

      const cJudul = row.getCell(3);
      cJudul.value = item.judulBerita;
      cJudul.alignment = { vertical: "top", horizontal: "left", wrapText: true };
      cJudul.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      cJudul.fill = zebraFill;
      cJudul.border = thinBorder;

      const cLink = row.getCell(4);
      if (item.linkBerita) {
        cLink.value = {
          text: item.linkBerita,
          hyperlink: item.linkBerita,
          tooltip: "Buka berita"
        };
        cLink.font = {
          name: "Calibri",
          size: 10,
          color: { argb: "FF0563C1" },
          underline: true
        };
      } else {
        cLink.value = "";
        cLink.font = { name: "Calibri", size: 10, color: { argb: "FF0F172A" } };
      }
      cLink.alignment = { vertical: "top", horizontal: "left", wrapText: true };
      cLink.fill = zebraFill;
      cLink.border = thinBorder;

      // Sesuaikan tinggi baris agar judul panjang tidak terpotong
      const approxLines = Math.max(
        1,
        Math.ceil(item.judulBerita.length / 56),
        Math.ceil(item.linkBerita.length / 52)
      );
      row.height = Math.max(20, approxLines * 15 + 4);
    });

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const today = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `laporan-seruyannews-${today}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);

    statusText.textContent = `Berhasil mengunduh ${currentRows.length} berita ke Excel.`;
  } catch (err) {
    statusText.textContent = `Gagal membuat Excel: ${err.message}`;
  } finally {
    btnExport.disabled = false;
  }
}

btnFetch.addEventListener("click", fetchPosts);
btnExport.addEventListener("click", exportToExcel);

if (sessionStorage.getItem(SESSION_KEY) === "1") {
  unlockApp();
} else {
  tokenInput.focus();
}