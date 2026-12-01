import { useEffect, useMemo, useRef, useState } from 'react';
import ForceGraph2D from 'react-force-graph-2d';

export default function GraphPage({ nodes, links, onCardClick, searchQuery, theme }) {
  const colors = theme === 'dark' ? { background: '#19232b', node: '#85bdf1', link: '#526c7e', text: '#e3ebf0' } : { background: '#eaf0f4', node: '#25639d', link: '#a8bdcc', text: '#2e3e49' };
  const container = useRef(null);
  const [size, setSize] = useState({ width: 800, height: 600 });
  // Библиотека изменяет узлы и связи при расчёте графа, поэтому передаём копии.
  const graphData = useMemo(() => ({ nodes: nodes.map(node => ({ ...node })), links: links.map(link => ({ ...link })) }), [nodes, links]);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  return <div ref={container} className="graph-wrapper">
    {!nodes.length ? <p className="status-message">{searchQuery.trim() ? 'Поиск не дал результатов. Измените запрос или выберите другую тему.' : 'Пока нет карточек для отображения.'}</p> : <>
      <p className="graph-hint">Приблизьте граф, чтобы увидеть названия. Нажмите на узел, чтобы открыть карточку.</p>
      <ForceGraph2D graphData={graphData} width={size.width} height={size.height}
        backgroundColor={colors.background} nodeColor={() => colors.node} linkColor={() => colors.link} linkWidth={2}
        nodeCanvasObject={(node, ctx, globalScale) => {
          ctx.beginPath();
          ctx.arc(node.x, node.y, 6, 0, Math.PI * 2);
          ctx.fillStyle = colors.node;
          ctx.fill();
          // В общем виде подписи скрыты, при приближении постепенно появляются.
          if (globalScale <= 3) return;
          const name = node.name.length > 24 ? `${node.name.slice(0, 23).trimEnd()}…` : node.name;
          const fontSize = 11 / globalScale;
          const labelY = node.y + 6 + 9 / globalScale;
          ctx.save();
          ctx.globalAlpha = Math.min(1, globalScale - 3);
          ctx.font = `${fontSize}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'top';
          // Подложка отделяет текст от проходящих под ним связей.
          const padding = 3 / globalScale;
          const width = ctx.measureText(name).width;
          ctx.fillStyle = colors.background;
          ctx.fillRect(node.x - width / 2 - padding, labelY - padding, width + padding * 2, fontSize + padding * 2);
          ctx.fillStyle = colors.text;
          ctx.fillText(name, node.x, labelY);
          ctx.restore();
        }} onNodeClick={onCardClick} />
    </>}
  </div>;
}
