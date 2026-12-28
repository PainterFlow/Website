type Period = { label: string; points: { views: number; bots: number }[] };

export function dashboardStars(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const periods: Period[] = JSON.parse(canvas.dataset.periods || "null") || [];
  const tab = canvas.dataset.dashboard;
  let index = 0, offset = 0, start = -Infinity;
  const background = Array.from({ length: 950 }, () => [Math.random(), Math.random(), Math.random()]);
  const tau = 2 * Math.PI;
  function star(x: number, y: number, radius: number, color = "#deefff") {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, tau);
    ctx.fill();
  }
  function draw(now = performance.now()) {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const scale = Math.min(2, devicePixelRatio);
    canvas.width = w * scale;
    canvas.height = h * scale;
    ctx.scale(scale, scale);
    for (const [x,y,r] of background) star(w*x,h*y,r*.9,"#a4cbee88");
    ctx.translate(w/2,h*.4);
    const size = Math.min(w*.28,h*.26);
    if (tab === "settings") {
      const t = Math.min(1,(now-start)/850);
      ctx.rotate(tau*t*t*(3-2*t));
      for (let i=0; i<680; i++) {
        const a = i*tau/680;
        const r = size*(.84+.16*Math.max(-1,Math.min(1,Math.cos(8*a)*3)));
        star(r*Math.cos(a),r*Math.sin(a),1.2);
        if (i%4 === 0) star(size*.32*Math.cos(a),size*.32*Math.sin(a),1);
        if (t<1 && i%10 === 0) {
          const distance = size*(1+t*(1+i%9/5));
          star(distance*Math.cos(a),distance*Math.sin(a),2*(1-t),"#ffbf74");
        }
      }
      if (t<1) requestAnimationFrame(draw);
    } else if (tab === "users") {
      for (const [x,y,r] of background) {
        const a = x*10 + Math.floor(y*3)*tau/3 + r*.55;
        for (const side of [-1,0,1]) {
          const d = size*x*(side ? .65 : 1.2);
          star(w*side*.31+d*Math.cos(a),size*side*.32+d*Math.sin(a)*.56, .35+r*.8,side ? "#f0b575aa" : "#c0e8ffcc");
        }
      }
    } else if (tab === "stats" && periods.length) {
      const { points, label } = periods[index];
      const peak = Math.max(1,...points.flatMap(p => [p.views,p.bots]));
      const width = Math.min(w*.73,650);
      for (const key of ["views","bots"] as const) {
        for (let i=0; i<=width; i+=3) {
          const at = i/width*(points.length-1);
          const f = at%1;
          const v = points[Math.floor(at)][key]*(1-f)+points[Math.ceil(at)][key]*f;
          star(i-width/2, size*(.68-1.6*v/peak)+(key==="bots"?3:0),1.25,key==="bots"?"#f0b575":"#82dcb0");
        }
      }
      ctx.fillStyle = "#eee";
      ctx.textAlign = "center";
      ctx.font = "15px system-ui";
      ctx.fillText(label,0,size*1.1);
    } else if (tab === "audit") {
      const row = size*.46;
      for (let i=-3;i<=3;i++) {
        const y = row*i-offset%row;
        ctx.globalAlpha = Math.max(0,1-Math.abs(y)/(row*3));
        for (let j=0;j<40;j++) star(-size*1.35+9*Math.cos(tau*j/40),y+9*Math.sin(tau*j/40),.9);
        for (let j=0;j<66;j++) {
          const x = -size+j*size/28;
          star(x,y-4,.95);
          if (j<39) star(x,y+5,.75,"#82dcb0");
        }
      }
    }
  }
  new ResizeObserver(() => draw()).observe(canvas);
  if (tab === "settings") canvas.ondblclick = () => {
    if (performance.now()-start < 850 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    start = performance.now();
    draw();
  };
  if (tab === "stats") {
    const buttons = document.querySelectorAll<HTMLButtonElement>("#traffic-range-options button");
    buttons.forEach((button,i) => button.addEventListener("click", () => { index=i; draw(); }));
    canvas.onclick = () => buttons[(index+1)%buttons.length]?.click();
  }
  if (tab === "audit") {
    const overList = (x: number) => Math.abs(x-canvas.clientWidth/2)<Math.min(180,canvas.clientWidth*.4);
    canvas.addEventListener("wheel", e => {
      if (!overList(e.offsetX) || e.ctrlKey) return;
      e.preventDefault();
      offset += e.deltaY;
      draw();
    }, { passive: false });
    let lastTap = -Infinity, y = 0;
    canvas.onpointerdown = e => {
      y = e.clientY;
      if (e.pointerType === "touch" && overList(e.offsetX)) {
        canvas.style.touchAction = "pinch-zoom";
        lastTap = performance.now();
      }
    };
    canvas.onpointermove = e => {
      if (!e.buttons || !overList(e.offsetX)) return;
      offset += y-e.clientY;
      y = e.clientY;
      draw();
    };
    canvas.onpointerup = () => setTimeout(() => {
      if (performance.now()-lastTap >= 500) canvas.style.touchAction = "";
    }, 550);
  }
}
