// Courbe de prix utilisée par le widget (compact) et par la page historique.
// Le tracé est en escalier : un prix reste valable jusqu'au relevé suivant.

function createPriceChart(container, { compact = false } = {}) {
  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('class', 'pc-svg');
  svg.setAttribute('role', 'img');
  svg.setAttribute('tabindex', '0');
  const tip = el('div', 'pc-tip');
  tip.setAttribute('aria-live', 'polite');
  tip.hidden = true;
  container.replaceChildren(svg, tip);

  let entries = [];
  let target = null;
  let geometry = null;
  let active = -1;

  function shape(tag, attributes, text) {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }

  // Graduations rondes : 20, 22,50, 25… plutôt que 19,99, 22,49, 24,99.
  function priceScale(low, high) {
    const padding = low === high ? Math.max(1, low * 0.05) : 0;
    const min = Math.max(0, low - padding);
    const max = high + padding;
    const rough = (max - min) / 4;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= rough) * magnitude;
    const ticks = [];
    for (let i = Math.floor(min / step + 1e-9); ; i += 1) {
      ticks.push(i * step);
      if (i * step >= max - 1e-9) break;
    }
    return ticks;
  }

  function draw() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    svg.replaceChildren();
    hide();
    geometry = null;
    if (!entries.length || width < 40 || height < 30) return;

    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    const box = compact
      ? { left: 6, right: width - 6, top: 8, bottom: height - 8 }
      : { left: 62, right: width - 14, top: 16, bottom: height - 30 };

    const prices = entries.map((entry) => entry.price);
    const low = Math.min(...prices);
    const high = Math.max(...prices);
    // La ligne d'alerte n'étire l'échelle que si elle reste proche des prix.
    const showTarget = target !== null && target >= low * 0.6 && target <= high * 1.4;
    const ticks = priceScale(showTarget ? Math.min(low, target) : low, showTarget ? Math.max(high, target) : high);
    const minPrice = ticks[0];
    const maxPrice = ticks.at(-1);

    const start = entries[0].time;
    const span = entries.at(-1).time - start;
    const x = (time) => (span ? box.left + ((time - start) / span) * (box.right - box.left) : (box.left + box.right) / 2);
    const y = (price) => box.top + (1 - (price - minPrice) / (maxPrice - minPrice)) * (box.bottom - box.top);

    // Périodes de solde (la vue compacte n'a pas de légende pour les expliquer)
    for (let i = 0; !compact && i < entries.length; i += 1) {
      if (!entries[i].onSale) continue;
      let end = i;
      while (end + 1 < entries.length && entries[end + 1].onSale) end += 1;
      const from = x(entries[i].time);
      const to = x(entries[Math.min(end + 1, entries.length - 1)].time);
      svg.append(shape('rect', { class: 'pc-sale', x: from, y: box.top, width: Math.max(4, to - from), height: box.bottom - box.top }));
      i = end;
    }

    if (!compact) {
      const label = (value) => (ticks.every(Number.isInteger) ? `${value} €` : formatPrice(value));
      for (const tick of ticks) {
        svg.append(
          shape('line', { class: 'pc-grid', x1: box.left, x2: box.right, y1: y(tick), y2: y(tick) }),
          shape('text', { class: 'pc-axis', x: box.left - 10, y: y(tick) + 4, 'text-anchor': 'end' }, label(tick))
        );
      }
      const count = Math.max(2, Math.min(6, Math.floor((box.right - box.left) / 130)));
      let previous = '';
      for (let i = 0; i < (span ? count : 1); i += 1) {
        const time = start + (span * i) / (count - 1);
        const text = formatDate(time);
        if (text === previous) continue;
        previous = text;
        const anchor = !span ? 'middle' : i === 0 ? 'start' : i === count - 1 ? 'end' : 'middle';
        svg.append(shape('text', { class: 'pc-axis', x: x(time), y: height - 8, 'text-anchor': anchor }, text));
      }
    }

    // Courbe en escalier
    let line = `M${x(entries[0].time).toFixed(1)} ${y(entries[0].price).toFixed(1)}`;
    for (let i = 1; i < entries.length; i += 1) {
      line += `H${x(entries[i].time).toFixed(1)}`;
      if (entries[i].price !== entries[i - 1].price) line += `V${y(entries[i].price).toFixed(1)}`;
    }
    if (span) svg.append(shape('path', { class: 'pc-area', d: `${line}V${box.bottom}H${box.left}Z` }));
    svg.append(shape('path', { class: 'pc-line', d: line }));

    if (showTarget) {
      svg.append(shape('line', { class: 'pc-target', x1: box.left, x2: box.right, y1: y(target), y2: y(target) }));
      if (!compact) {
        const above = y(target) - 8 > box.top + 8;
        svg.append(shape('text', { class: 'pc-target-label', x: box.left + 6, y: y(target) + (above ? -8 : 16) }, `Alerte ${formatPrice(target)}`));
      }
    }

    // Peu de relevés : on les montre tous. Sinon, seulement les changements de prix et le dernier.
    entries.forEach((entry, index) => {
      const isLast = index === entries.length - 1;
      const changed = index > 0 && entry.price !== entries[index - 1].price;
      if (!isLast && (compact || (entries.length > 40 && !changed))) return;
      svg.append(shape('circle', { class: 'pc-dot', cx: x(entry.time), cy: y(entry.price), r: compact ? 3.5 : 4 }));
    });

    const cursor = shape('g', { class: 'pc-cursor', visibility: 'hidden' });
    const rule = shape('line', { class: 'pc-rule', y1: box.top, y2: box.bottom });
    const dot = shape('circle', { class: 'pc-dot pc-dot-active', r: compact ? 4.5 : 6 });
    cursor.append(rule, dot);
    svg.append(cursor);

    geometry = { x, y, width, cursor, rule, dot };
  }

  function show(index) {
    if (!geometry) return;
    active = Math.max(0, Math.min(entries.length - 1, index));
    const entry = entries[active];
    const px = geometry.x(entry.time);
    const py = geometry.y(entry.price);
    geometry.rule.setAttribute('x1', px);
    geometry.rule.setAttribute('x2', px);
    geometry.dot.setAttribute('cx', px);
    geometry.dot.setAttribute('cy', py);
    geometry.cursor.setAttribute('visibility', 'visible');

    tip.replaceChildren(el('strong', '', formatPrice(entry.price)), el('span', '', entry.live ? 'Prix en ce moment' : formatDateTime(entry.time)));
    if (entry.onSale) tip.append(el('span', '', entry.compareAt ? `Soldé, au lieu de ${formatPrice(entry.compareAt)}` : 'Soldé'));
    tip.hidden = false;

    // L'infobulle reste dans le cadre, et passe sous le point quand il est trop haut.
    const half = tip.offsetWidth / 2;
    tip.style.left = `${Math.max(half, Math.min(geometry.width - half, px))}px`;
    const above = py - tip.offsetHeight - 12;
    tip.style.top = `${!compact && above < 0 ? py + 14 : above}px`;
  }

  function hide() {
    active = -1;
    tip.hidden = true;
    geometry?.cursor.setAttribute('visibility', 'hidden');
  }

  function showNearest(event) {
    if (!geometry) return;
    const pointer = event.clientX - svg.getBoundingClientRect().left;
    let nearest = 0;
    entries.forEach((entry, index) => {
      if (Math.abs(geometry.x(entry.time) - pointer) < Math.abs(geometry.x(entries[nearest].time) - pointer)) nearest = index;
    });
    if (nearest !== active) show(nearest);
  }

  svg.addEventListener('pointermove', showNearest);
  svg.addEventListener('pointerdown', showNearest);
  svg.addEventListener('pointerleave', hide);
  svg.addEventListener('blur', hide);
  svg.addEventListener('keydown', (event) => {
    const last = entries.length - 1;
    const from = active === -1 ? last + (event.key === 'ArrowLeft' ? 1 : 0) : active;
    const next = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[event.key];
    if (event.key === 'Escape') hide();
    if (next === undefined) return;
    event.preventDefault();
    show(next);
  });

  new ResizeObserver(draw).observe(container);

  return {
    update(data) {
      entries = data.entries;
      target = data.target ?? null;
      if (entries.length) {
        const prices = entries.map((entry) => entry.price);
        svg.setAttribute('aria-label', `Évolution du prix du ${formatDate(entries[0].time)} au ${formatDate(entries.at(-1).time)} : `
          + `de ${formatPrice(Math.min(...prices))} à ${formatPrice(Math.max(...prices))}, dernier prix ${formatPrice(prices.at(-1))}. Flèches gauche et droite pour parcourir les relevés.`);
      }
      draw();
    }
  };
}
