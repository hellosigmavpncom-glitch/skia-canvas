import assert from "node:assert/strict"
import {performance} from "node:perf_hooks"
import skia from "../lib/index.js"

const {Canvas}=skia
const WIDTH=1280
const HEIGHT=720
const EXPECTED=WIDTH*HEIGHT*4
const OPTIONS={premultiplied:true}

function makeCanvas(){
  const canvas=new Canvas(WIDTH,HEIGHT,{gpu:false})
  const ctx=canvas.getContext("2d")
  ctx.fillStyle="#050713"
  ctx.fillRect(0,0,WIDTH,HEIGHT)
  const gradient=ctx.createLinearGradient(0,0,WIDTH,HEIGHT)
  gradient.addColorStop(0,"#27a9ff")
  gradient.addColorStop(0.48,"#8b36ff")
  gradient.addColorStop(1,"#25e5c0")
  ctx.globalAlpha=0.82
  ctx.fillStyle=gradient
  ctx.fillRect(28,30,WIDTH-56,HEIGHT-60)
  ctx.globalAlpha=0.37
  ctx.fillStyle="#f5f7ff"
  ctx.beginPath()
  ctx.arc(640,360,190,0,Math.PI*2)
  ctx.fill()
  ctx.globalAlpha=1
  ctx.lineWidth=13
  ctx.strokeStyle="#ff4267"
  ctx.beginPath()
  ctx.moveTo(65,620)
  ctx.bezierCurveTo(280,80,990,650,1210,100)
  ctx.stroke()
  ctx.font="bold 42px sans-serif"
  ctx.fillStyle="#050713"
  ctx.fillText("DIRECT RAW EXPORT CHECK",105,365)
  return canvas
}

function stats(samples){
  const sorted=[...samples].sort((a,b)=>a-b)
  return {
    samples: samples.length,
    meanMs: Number((samples.reduce((a,b)=>a+b,0)/samples.length).toFixed(3)),
    p50Ms: Number(sorted[Math.floor((sorted.length-1)*0.50)].toFixed(3)),
    p95Ms: Number(sorted[Math.floor((sorted.length-1)*0.95)].toFixed(3)),
    minMs: Number(sorted[0].toFixed(3)),
    maxMs: Number(sorted[sorted.length-1].toFixed(3))
  }
}

function time(fn){
  const start=performance.now()
  const output=fn()
  return {elapsed:performance.now()-start,output}
}

const regularCanvas=makeCanvas()
const directCanvas=makeCanvas()
try{
  const regular=regularCanvas.toBufferSync("raw",OPTIONS)
  const direct=directCanvas.toBufferDirect(OPTIONS)
  assert.equal(regular.length,EXPECTED,`Regular export length ${regular.length}; expected ${EXPECTED}`)
  assert.equal(direct.length,EXPECTED,`Direct export length ${direct.length}; expected ${EXPECTED}`)

  let differences=0,firstDifference=-1,maxAbsoluteDifference=0
  for(let i=0;i<EXPECTED;i++){
    if(regular[i]!==direct[i]){
      differences++
      if(firstDifference<0) firstDifference=i
      const delta=Math.abs(regular[i]-direct[i])
      if(delta>maxAbsoluteDifference) maxAbsoluteDifference=delta
    }
  }
  if(differences){
    throw new Error(`Pixel mismatch: ${differences} bytes differ; first offset ${firstDifference}; max channel delta ${maxAbsoluteDifference}`)
  }
  console.log(JSON.stringify({pixelComparison:"PASS",width:WIDTH,height:HEIGHT,bytes:EXPECTED,byteDifferences:0},null,2))

  for(let i=0;i<6;i++){
    regularCanvas.toBufferSync("raw",OPTIONS)
    directCanvas.toBufferDirect(OPTIONS)
  }
  const regularTimes=[],directTimes=[]
  for(let i=0;i<30;i++){
    if(i%2===0){
      regularTimes.push(time(()=>regularCanvas.toBufferSync("raw",OPTIONS)).elapsed)
      directTimes.push(time(()=>directCanvas.toBufferDirect(OPTIONS)).elapsed)
    }else{
      directTimes.push(time(()=>directCanvas.toBufferDirect(OPTIONS)).elapsed)
      regularTimes.push(time(()=>regularCanvas.toBufferSync("raw",OPTIONS)).elapsed)
    }
  }
  const regularStats=stats(regularTimes)
  const directStats=stats(directTimes)
  console.log(JSON.stringify({
    benchmark:{width:WIDTH,height:HEIGHT,format:"RGBA8888 premultiplied",iterations:30,regular:regularStats,direct:directStats,speedup: Number((regularStats.meanMs/directStats.meanMs).toFixed(3))}
  },null,2))
}catch(error){
  console.error(error.stack||error)
  process.exitCode=1
}finally{
  regularCanvas.dispose()
  directCanvas.dispose()
}
