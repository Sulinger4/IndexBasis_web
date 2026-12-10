(() => {
  const panel = document.querySelector("#realtime-basis");
  const status = panel.querySelector(".realtime-status");
  const heading = panel.querySelector("thead tr");
  const body = panel.querySelector("tbody");
  const controls = panel.querySelectorAll("[data-realtime-prefix]");
  const configuredUrl = document.querySelector('meta[name="realtime-basis-url"]').content;
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  const endpoint = configuredUrl || (local ? "http://127.0.0.1:18091/api/realtime" : "");
  const groups = [
    ["实际数据", [
      ["现货价格", "spotPrice", 2], ["期货价格", "futuresPrice", 2],
      ["当前基差", "basis", 2], ["非年化升贴水率", "premiumDiscountRatePct", 2, "%"],
      ["年化升贴水率", "annualizedRate", 2, "%"],
    ]],
    ["根据基差求利率", [
      ["期内分红", "periodDividend", 4], ["矫正基差", "correctedBasis", 2],
      ["年化升贴水率（剔除期内分红）", "adjustedAnnualizedRate", 2, "%"],
    ]],
  ];
  const quoteClock = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai", dateStyle: "short", timeStyle: "medium", hour12: false,
  });
  let prefix = "IH";
  let snapshot;

  function cell(row, tag, value, scope) {
    const element = document.createElement(tag);
    element.textContent = value;
    if (scope) element.scope = scope;
    row.append(element);
    return element;
  }

  function render() {
    const rows = snapshot?.rows.filter((row) => row.prefix === prefix) ?? [];
    heading.replaceChildren();
    body.replaceChildren();
    cell(heading, "th", "指标", "col");
    for (let i = 0; i < 4; i++) cell(heading, "th", rows[i]?.contract ?? "—", "col");
    for (const [group, metrics] of groups) {
      const divider = body.insertRow();
      divider.className = "realtime-group";
      cell(divider, "th", group).colSpan = 5;
      for (const [label, key, digits, suffix = ""] of metrics) {
        const line = body.insertRow();
        cell(line, "th", label, "row");
        for (let i = 0; i < 4; i++) {
          const value = rows[i]?.[key];
          cell(line, "td", Number.isFinite(value) ? value.toFixed(digits) + suffix : "—");
        }
      }
    }
  }

  function setStatus(label) {
    const time = snapshot ? " · 行情时间 " + quoteClock.format(new Date(snapshot.displayQuoteTime ?? snapshot.quoteTime)) : "";
    status.textContent = label + time;
  }

  async function refresh() {
    try {
      const reply = await fetch(endpoint, { cache: "no-store", signal: AbortSignal.timeout(10000) });
      if (!reply.ok) throw new Error("Realtime request failed");
      const data = await reply.json();
      if (data.snapshot) {
        const candidate = data.snapshot;
        if (!Array.isArray(candidate.rows) || candidate.rows.length !== 16 ||
            !Number.isFinite(Date.parse(candidate.quoteTime))) throw new Error("Invalid snapshot");
        snapshot = candidate;
        render();
      }
      const labels = { trading: "交易中", closed: "非交易时段", stale: "行情暂未更新", waiting: "等待盘中行情" };
      setStatus(labels[data.status] ?? "行情状态未知");
    } catch {
      setStatus(snapshot ? "连接暂不可用 · 保留上次行情" : "盘中行情暂不可用");
    } finally {
      window.setTimeout(refresh, 60000 - Date.now() % 60000 + 1500);
    }
  }

  controls.forEach((button) => button.addEventListener("click", () => {
    prefix = button.dataset.realtimePrefix;
    controls.forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
    render();
  }));
  render();
  if (endpoint) refresh();
  else setStatus("盘中数据尚未接入");
})();
