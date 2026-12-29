import{bq as H,ou as Gt,bF as fe,bH as Se,e_ as st,es as v,ed as b,bu as lt,bs as D,br as Ee,ov as kt,kj as wt,ea as mt,eb as j,cg as Te,ow as jt,mA as Ut,ox as Vt,iJ as tt,h3 as I,h2 as pe,bI as Pe,ko as Le,bx as $,oy as Ie,d$ as Oe,ki as zt,mj as Ge,oz as Kt,oA as k,h4 as ut,kg as Fe,oj as Me,oB as Ce,oC as He,hk as it,bJ as ke,j4 as Nt,gT as we,bC as nt,a_ as Jt,km as Ue,eI as Ye,hg as ve,ap as We}from"./outline_fonts-Dkz0ANjz.js";import{b as ye,D as Ft,P as Q,a as qt,g as C,c as _t,h as K,U as Yt,t as J,p as Be}from"./io-Csoj69HY.js";import{a1 as rt,N as ot,a9 as Xe,c7 as je}from"./project_archiver-D2GbnpGF.js";import{a as Ve,S as ze,P as Ke}from"./SVG_plotter-CjGeyhbZ.js";class vt{constructor(){this.Center={x:0,y:0},this.MajorRadius=0,this.MinorRadius=0,this.Rotation=H,this.StartAngle=H,this.EndAngle=Gt}static fromRadii(t,e,s,i,n=H,r=Gt){const o=new vt;return o.Center={x:t.x,y:t.y},o.MajorRadius=e,o.MinorRadius=s,o.Rotation=i,o.StartAngle=n,o.EndAngle=r,o}static fromMajorAxis(t,e,s,i=H,n=Gt,r=!1){const o=new vt;o.Center={x:t.x,y:t.y},o.StartAngle=i,o.EndAngle=n;const h=Math.hypot(e.x,e.y);return o.MajorRadius=r?Math.trunc(h):h,o.MinorRadius=r?Math.trunc(o.MajorRadius*s):o.MajorRadius*s,o.Rotation=new fe(Math.atan2(e.y,e.x),Se.RADIANS_T),o}}const Zt=15,w=K,Qt=(c,t)=>c.r===t.r&&c.g===t.g&&c.b===t.b&&c.a===t.a;function P(c){if(Number.isNaN(c))return"nan";if(!Number.isFinite(c))return c>0?"inf":"-inf";let t=Object.is(c,-0)?`-${0 .toFixed(16)}`:c.toFixed(16);for(;t.length>0&&t[t.length-1]==="0";)t=t.slice(0,-1);return t}function Rt(c){return Number.isNaN(c)?"nan":Number.isFinite(c)?Object.is(c,-0)?`-${0 .toFixed(8)}`:c.toFixed(8):c>0?"inf":"-inf"}function Je(c){switch(c){case v.DEFAULT:case v.SOLID:return"CONTINUOUS";case v.DASH:return"DASHED";case v.DOT:return"DOTTED";case v.DASHDOT:return"DASHDOT";case v.DASHDOTDOT:return"DIVIDE";default:return"CONTINUOUS"}}const ht=[["BLACK",250],["RED",14],["YELLOW",52],["GREEN",94],["CYAN",134],["BLUE",174],["MAGENTA",214],["WHITE",250],["BROWN",54],["ORANGE",32],["LIGHTRED",12],["LIGHTYELLOW",51],["LIGHTGREEN",92],["LIGHTCYAN",132],["LIGHTBLUE",172],["LIGHTMAGENTA",212],["LIGHTORANGE",30],["LIGHTGRAY",9],["DARKRED",16],["DARKYELLOW",41],["DARKGREEN",96],["DARKCYAN",136],["DARKBLUE",176],["DARKMAGENTA",216],["DARKBROWN",56],["DARKORANGE",34],["DARKGRAY",8],["PURERED",1],["PUREYELLOW",2],["PUREGREEN",3],["PURECYAN",4],["PUREBLUE",5],["PUREMAGENTA",6],["PUREORANGE",40],["PUREGRAY",57],["REDONE",11],["REDTWO",13],["REDTHREE",15],["REDFOUR",17],["REDFIVE",18],["REDSIX",19],["ORANGEONE",20],["ORANGETWO",21],["ORANGETHREE",22],["ORANGEFOUR",23],["ORANGEFIVE",24],["REDSEVEN",25],["REDEIGHT",26],["ORANGESIX",27],["REDNINE",28],["ORANGESEVEN",29],["ORANGEEIGHT",31],["ORANGENINE",33],["ORANGETEN",35],["ORANGEELEVEN",36],["ORANGETWELVE",37],["ORANGETHIRTEEN",38],["ORANGEFOURTEEN",39],["YELLOWONE",42],["YELLOWTWO",43],["YELLOWTHREE",44],["YELLOWFOUR",45],["YELLOWFIVE",46],["YELLOWSIX",47],["YELLOWSEVEN",48],["YELLOWEIGHT",49],["YELLOWNINE",53],["YELLOWTEN",55],["YELLOWELEVEN",58],["YELLOWTWELVE",59],["YELLOWTHIRTEEN",60],["YELLOWFOURTEEN",61],["GREENONE",62],["GREENTWO",63],["GREENTHREE",64],["GREENFOUR",65],["GREENFIVE",66],["GREENSIX",67],["GREENSEVEN",68],["GREENEIGHT",69],["GREENNINE",70],["GREENTEN",71],["GREENELEVEN",72],["GREENTWELVE",73],["GREENTHIRTEEN",74],["GREENFOURTEEN",75],["GREENFIFTEEN",76],["GREENSIXTEEN",77],["GREENSEVENTEEN",78],["GREENEIGHTEEN",79],["GREENNINETEEN",80],["GREENTWENTY",81],["GREENTWENTYONE",82],["GREENTWENTYTWO",83],["GREENTWENTYTHREE",84],["GREENTWENTYFOUR",85],["GREENTWENTYFIVE",86],["GREENTWENTYSIX",87],["GREENTWENTYSEVEN",88],["GREENTWENTYEIGHT",89],["GREENTWENTYNINE",90],["GREENTHIRTY",91],["GREENTHIRTYONE",93],["GREENTHIRTYTWO",95],["GREENTHIRTYTHREE",97],["GREENTHIRTYFOUR",98],["GREENTHIRTYFIVE",99],["GREENTHIRTYSIX",100],["GREENTHIRTYSEVEN",101],["GREENTHIRTYEIGHT",102],["GREENTHIRTYNINE",103],["GREENFORTY",104],["GREENFORTYONE",105],["GREENFORTYTWO",106],["GREENFORTYTHREE",107],["GREENFORTYFOUR",108],["GREENFORTYFIVE",109],["GREENFORTYSIX",110],["GREENFORTYSEVEN",111],["GREENFORTYEIGHT",112],["GREENFORTYNINE",113],["GREENFIFTY",114],["GREENFIFTYONE",115],["GREENFIFTYTWO",116],["GREENFIFTYTHREE",117],["GREENFIFTYFOUR",118],["GREENFIFTYFIVE",119],["GREENFIFTYSIX",120],["GREENFIFTYSEVEN",121],["GREENFIFTYEIGHT",122],["GREENFIFTYNINE",123],["GREENSIXTY",124],["GREENSIXTYONE",125],["GREENSIXTYTWO",126],["GREENSIXTYTHREE",127],["GREENSIXTYFOUR",128],["GREENSIXTYFIVE",129],["CYANONE",131],["CYANTWO",133],["CYANTHREE",135],["CYANFOUR",137],["CYANFIVE",138],["CYANSIX",139],["CYANSEVEN",140],["BLUEONE",141],["BLUETWO",142],["BLUETHREE",143],["BLUEFOUR",144],["BLUEFIVE",145],["BLUESIX",146],["BLUESEVEN",147],["BLUEEIGHT",148],["BLUENINE",149],["BLUETEN",150],["BLUEELEVEN",151],["BLUETWELVE",152],["BLUETHIRTEEN",153],["BLUEFOURTEEN",154],["BLUEFIFTEEN",155],["BLUESIXTEEN",156],["BLUESEVENTEEN",157],["BLUEEIGHTEEN",158],["BLUENINETEEN",159],["BLUETWENTY",160],["BLUETWENTYONE",161],["BLUETWENTYTWO",162],["BLUETWENTYTHREE",163],["BLUETWENTYFOUR",164],["BLUETWENTYFIVE",165],["BLUETWENTYSIX",166],["BLUETWENTYSEVEN",167],["BLUETWENTYEIGHT",168],["BLUETWENTYNINE",169],["BLUETHIRTY",170],["BLUETHIRTYONE",171],["BLUETHIRTYTWO",177],["BLUETHIRTYETHREE",178],["BLUETHIRTYFOUR",179],["VIOLETONE",180],["VIOLETTWO",181],["VIOLETTHREE",182],["VIOLETFOUR",183],["VIOLETFIVE",184],["VIOLETSIX",185],["VIOLETSEVEN",186],["VIOLETEIGHT",187],["VIOLETNINE",188],["VIOLETTEN",189],["VIOLETELEVEN",190],["VIOLETTWELVE",191],["VIOLETTHIRTEEN",192],["VIOLETFOURTEEN",193],["VIOLETFIFTEEN",194],["VIOLETSIXTEEN",195],["VIOLETSEVENTEEN",196],["VIOLETEIGHTEEN",197],["VIOLETNINETEEN",198],["VIOLETTWENTY",199],["VIOLETTWENTYONE",200],["VIOLETTWENTYTWO",201],["VIOLETTWENTYTHREE",202],["VIOLETTWENTYFOUR",203],["VIOLETTWENTYFIVE",204],["VIOLETTWENTYSIX",205],["VIOLETTWENTYSEVEN",206],["VIOLETTWENTYEIGHT",207],["VIOLETTWENTYNINE",208],["VIOLETTHIRTY",209],["MAGENTAONE",210],["MAGENTATWO",211],["MAGENTATHREE",213],["MAGENTAFOUR",215],["MAGENTAFIVE",217],["MAGENTASIX",218],["MAGENTASEVEN",219],["MAGENTAEIGHT",220],["MAGENTANINE",221],["MAGENTATEN",222],["MAGENTAELEVEN",223],["MAGENTATWELVE",224],["MAGENTATHIRTEEN",225],["MAGENTAFOURTEEN",226],["REDTEN",227],["REDELEVEN",228],["VIOLETFIFTEEN",229],["REDTWELVE",230],["REDTHIRTEEN",231],["REDFOURTEEN",232],["REDFIFTEEN",233],["REDSIXTEEN",234],["REDSEVENTEEN",235],["REDEIGHTEEN",236],["REDNINETEEN",237],["REDTWENTY",238],["REDTWENTYONE",239],["REDTWENTYTWO",240],["REDTWENTYTHREE",241],["REDTWENTYFOUR",242],["REDTWENTYFIVE",243],["REDTWENTYSIX",244],["REDTWENTYSEVEN",245],["REDTWENTYEIGHT",246],["REDTWENTYNINE",247],["REDTHIRTY",248],["REDTHIRTYONE",249],["GRAYONE",251],["GRAYTWO",252],["GRAYTHREE",253],["GRAYFOUR",254]],te=[[0,0,0],[0,0,127],[0,165,165],[0,127,0],[127,127,0],[127,0,0],[127,0,127],[255,255,255],[0,127,127],[0,82,165],[0,0,165],[127,255,255],[0,165,0],[165,165,0],[165,0,0],[165,0,165],[0,127,255],[192,192,192],[0,0,76],[127,223,255],[0,76,0],[76,76,0],[76,0,0],[76,0,76],[0,76,76],[0,63,127],[128,128,128],[0,0,255],[0,255,255],[0,255,0],[255,255,0],[255,0,0],[255,0,255],[0,191,255],[38,76,76],[127,127,255],[82,82,165],[63,63,127],[38,38,76],[0,0,38],[19,19,38],[0,63,255],[127,159,255],[0,41,165],[82,103,165],[0,31,127],[63,79,127],[0,19,76],[38,47,76],[0,9,38],[19,23,38],[127,191,255],[82,124,165],[63,95,127],[0,38,76],[38,57,76],[0,19,38],[19,28,38],[0,124,165],[82,145,165],[0,95,127],[63,111,127],[0,57,76],[38,66,76],[0,28,38],[19,33,38],[82,165,165],[63,127,127],[0,38,38],[19,38,38],[0,255,191],[127,255,223],[0,165,124],[82,165,145],[0,127,95],[63,127,111],[0,76,57],[38,76,66],[0,38,28],[19,38,33],[0,255,127],[127,255,191],[0,165,82],[82,165,124],[0,127,63],[63,127,95],[0,76,38],[38,76,57],[0,38,19],[19,38,28],[0,255,63],[127,255,159],[0,165,41],[82,165,103],[0,127,31],[63,127,79],[0,76,19],[38,76,47],[0,38,9],[19,38,23],[0,255,0],[127,255,127],[82,165,82],[63,127,63],[38,76,38],[0,38,0],[19,38,19],[63,255,0],[159,255,127],[41,165,0],[103,165,82],[31,127,0],[79,127,63],[19,76,0],[47,76,38],[9,38,0],[23,88,19],[127,255,0],[191,255,127],[82,165,0],[95,127,63],[63,127,0],[95,127,63],[38,76,0],[57,76,38],[19,38,0],[28,88,19],[191,255,0],[223,255,127],[124,165,0],[145,165,82],[95,127,0],[111,127,63],[57,76,0],[66,76,38],[28,38,0],[88,88,19],[255,255,127],[165,165,82],[127,127,63],[76,76,38],[38,38,0],[88,88,19],[255,191,0],[255,223,127],[165,124,0],[165,145,82],[127,95,0],[127,111,63],[76,57,0],[126,66,38],[38,28,0],[88,88,19],[255,127,0],[255,191,127],[165,82,0],[165,124,82],[127,63,0],[127,95,63],[76,38,0],[126,57,38],[38,19,0],[88,28,19],[255,63,0],[255,159,127],[165,41,0],[165,103,82],[127,31,0],[127,79,63],[76,19,0],[126,47,38],[38,9,0],[88,23,19],[255,0,0],[255,127,127],[126,38,38],[38,0,0],[88,19,19],[255,0,63],[255,127,159],[165,0,41],[165,82,103],[127,0,31],[127,63,79],[76,0,19],[126,38,47],[38,0,9],[88,19,23],[255,0,127],[255,127,191],[165,0,82],[165,82,124],[127,0,63],[127,63,95],[76,0,38],[126,38,57],[38,0,19],[88,19,28],[255,0,191],[255,127,223],[165,0,124],[165,82,145],[127,0,95],[127,63,111],[76,0,57],[76,38,66],[38,0,28],[88,19,88],[255,0,255],[255,127,255],[165,82,165],[127,63,127],[76,38,76],[38,0,38],[88,19,88],[191,0,255],[223,127,255],[124,0,165],[145,82,165],[95,0,127],[111,63,127],[57,0,76],[66,38,76],[28,0,38],[88,19,88],[127,0,255],[191,127,255],[82,0,165],[124,82,165],[63,0,127],[95,63,127],[38,0,76],[57,38,76],[19,0,38],[28,19,88],[63,0,255],[159,127,255],[41,0,165],[103,82,165],[31,0,127],[79,63,127],[19,0,76],[47,38,76],[9,0,38],[23,19,88],[101,101,101],[102,102,102],[153,153,153],[204,204,204]];function ee(c,t,e){let s=0,i=Number.MAX_SAFE_INTEGER;for(let n=0;n<te.length;n++){const[r,o,h]=te[n],l=(c-h)*(c-h)+(t-o)*(t-o)+(e-r)*(e-r);l<i&&(i=l,s=n)}return s}const se=[{name:"ByBlock",description:"",elementCount:0,patternLength:0,dashes:""},{name:"ByLayer",description:"",elementCount:0,patternLength:0,dashes:""},{name:"CONTINUOUS",description:"Solid line",elementCount:0,patternLength:0,dashes:""},{name:"DASHDOT",description:"Dash Dot ____ _ ____ _",elementCount:4,patternLength:2,dashes:` 49
1.25
 74
0
 49
-0.25
 74
0
 49
0.25
 74
0
 49
-0.25
 74
0
`},{name:"DASHED",description:"Dashed __ __ __ __ __",elementCount:2,patternLength:.75,dashes:` 49
0.5
 74
0
 49
-0.25
 74
0
`},{name:"DOTTED",description:"Dotted .  .  .  .",elementCount:2,patternLength:.2,dashes:` 49
0.0
 74
0
 49
-0.2
 74
0
`}],qe=["KICAD","KICADB","KICADI","KICADBI"],Ze="A3",ie=420,ne=297,Qe=1024,ts=new TextEncoder;class es extends ye{constructor(t=null){super(),this.m_plotUnits=Ft.INCH,this.m_unitScalingFactor=1e-4,this.m_measurementDirective=0,this.m_insUnits=1,this.m_textAsLines=!0,this.m_currentColor=st,this.m_currentLineType=v.SOLID,this.m_handle=0,this.m_modelSpaceHandle="",this.m_plotStyleNormalHandle="",this.m_plotStyleNameDictHandle="",this.m_namedObjectDictHandle="",this.m_layoutDictHandle="",this.m_dxfLayouts=[],this.out=[],this.m_renderSettings=t,this.m_textAsLines=!0,this.m_currentColor=st,this.m_currentLineType=v.SOLID,this.SetUnits(Ft.INCH)}GetPlotterType(){return Q.DXF}static GetDefaultFileExtension(){return"dxf"}renderSettings(){if(!this.m_renderSettings)throw new Error("plotter has no render settings");return this.m_renderSettings}emit(t){for(const e of ts.encode(t))this.out.push(e)}putLatin1(t){this.out.push(t&255)}bytes(){return Uint8Array.from(this.out)}text(){let t="";for(const e of this.out)t+=String.fromCharCode(e);return t}SetUnits(t){switch(this.m_plotUnits=t,t){case Ft.MM:this.m_unitScalingFactor=.00254,this.m_measurementDirective=1,this.m_insUnits=4;break;default:this.m_unitScalingFactor=1e-4,this.m_measurementDirective=0,this.m_insUnits=1}}GetUnits(){return this.m_plotUnits}SetViewport(t,e,s,i){this.m_plotOffset=t,this.m_plotScale=s,this.m_paperSize={x:0,y:0},this.m_IUsPerDecimil=e,this.m_iuPerDeviceUnit=1/e,this.m_iuPerDeviceUnit*=this.m_unitScalingFactor,this.m_currentColor=st}SetCurrentLineWidth(t,e){this.m_currentPenWidth=0}SetColor(t){this.m_colorMode||Qt(t,st)||Qt(t,Te)?this.m_currentColor=t:this.m_currentColor=st}SetTextMode(t){t!==qt.DEFAULT&&(this.m_textAsLines=t!==qt.NATIVE)}SetDash(t,e){this.m_currentLineType=e}GetCurrentLayerName(t,e){const s=e!==void 0?e:this.m_layer;switch(t){case C.Layer_Name:case C.Current_Layer_Name:{if(this.m_layersToExport.length===0){const n=t===C.Current_Layer_Name?this.m_currentColor:this.renderSettings().GetLayerColor(s),r=ee(Math.trunc(n.r*255),Math.trunc(n.g*255),Math.trunc(n.b*255));return ht[r][0]}const i=this.m_layersToExport.find(n=>n[0]===s);return i!==void 0?i[1]:"BLACK"}case C.Layer_Color_Name:case C.Current_Layer_Color_Name:{const i=t===C.Current_Layer_Color_Name?this.renderSettings().GetLayerColor(this.GetLayer()):this.renderSettings().GetLayerColor(s),n=ee(Math.trunc(i.r*255),Math.trunc(i.g*255),Math.trunc(i.b*255));return ht[n][0]}default:return"Unknown Mode"}}nextHandle(){return(++this.m_handle).toString(16).toUpperCase()}emitEntityHandle(t,e,s,i=""){const n=this.nextHandle(),r=i===""?this.m_modelSpaceHandle:i;return this.emit(`  0
${t}
  5
${n}
330
${r}
100
AcDbEntity
  8
${s}
`),e&&this.emit(`100
${e}
`),n}emitSymbolTableHeader(t,e){const s=this.nextHandle();return this.emit(`  0
TABLE
  2
${t}
  5
${s}
330
0
100
AcDbSymbolTable
 70
${e}
`),s}StartPlot(t=""){this.m_handle=0,this.m_modelSpaceHandle="",this.emit(`  0
SECTION
  2
HEADER
  9
$ACADVER
  1
AC1018
  9
$HANDSEED
  5
FFFFFFFF
  9
$ANGBASE
  50
0.0
  9
$ANGDIR
  70
1
  9
$MEASUREMENT
  70
${this.m_measurementDirective}
  9
$INSUNITS
  70
${this.m_insUnits}
  0
ENDSEC
`),this.emit(`  0
SECTION
  2
TABLES
`);const e=this.emitSymbolTableHeader("APPID",1);this.emit(`  0
APPID
  5
${this.nextHandle()}
330
${e}
100
AcDbSymbolTableRecord
100
AcDbRegAppTableRecord
  2
ACAD
 70
0
  0
ENDTAB
`);const s=this.emitSymbolTableHeader("LTYPE",se.length);for(const d of se)this.emit(`  0
LTYPE
  5
${this.nextHandle()}
330
${s}
100
AcDbSymbolTableRecord
100
AcDbLinetypeTableRecord
  2
${d.name}
 70
0
  3
${d.description}
 72
65
 73
${d.elementCount}
 40
${String(d.patternLength)}
${d.dashes}`);this.emit(`  0
ENDTAB
`);const i=this.emitSymbolTableHeader("STYLE",4);for(let d=0;d<4;d++)this.emit(`  0
STYLE
  5
${this.nextHandle()}
330
${i}
100
AcDbSymbolTableRecord
100
AcDbTextStyleTableRecord
  2
${qe[d]}
 70
0
 40
0
 41
1
 42
1
 50
${String(d<2?0:Zt)}
 71
0
  3
isocp.shx
`);this.emit(`  0
ENDTAB
`);let n=this.m_layersToExport.length===0?ht.length:this.m_layersToExport.length;!this.GetColorMode()&&this.m_layersToExport.length===0&&(n=1);const r=this.emitSymbolTableHeader("LAYER",n+1);this.m_plotStyleNormalHandle=this.nextHandle(),this.m_plotStyleNameDictHandle=this.nextHandle(),this.emit(`  0
LAYER
  5
${this.nextHandle()}
330
${r}
100
AcDbSymbolTableRecord
100
AcDbLayerTableRecord
  2
0
 70
0
 62
7
  6
CONTINUOUS
390
${this.m_plotStyleNormalHandle}
`);let o="",h=0,l=!1,a=st;for(let d=0;d<n;d++){if(this.m_layersToExport.length!==0){o=this.GetCurrentLayerName(C.Layer_Name,this.m_layersToExport[d][0]);const f=this.GetCurrentLayerName(C.Layer_Color_Name,this.m_layersToExport[d][0]),T=ht.find(x=>x[0]===f);h=T!==void 0?T[1]:7,a=this.renderSettings().GetLayerColor(this.m_layersToExport[d][0]),l=!0}else o=ht[d][0],h=ht[d][1];if(this.emit(`  0
LAYER
  5
${this.nextHandle()}
330
${r}
100
AcDbSymbolTableRecord
100
AcDbLayerTableRecord
  2
${o}
 70
0
 62
${h}
`),l){const f=Math.trunc(a.r*255),T=Math.trunc(a.g*255),x=Math.trunc(a.b*255),y=f<<16|T<<8|x;this.emit(`420
${y}
`)}this.emit(`  6
CONTINUOUS
390
${this.m_plotStyleNormalHandle}
`)}this.emit(`  0
ENDTAB
`);for(const d of["VPORT","VIEW","UCS"])this.emitSymbolTableHeader(d,0),this.emit(`  0
ENDTAB
`);const m=this.emitSymbolTableHeader("DIMSTYLE",1);this.emit(`100
AcDbDimStyleTable
 71
0
  0
DIMSTYLE
105
${this.nextHandle()}
330
${m}
100
AcDbSymbolTableRecord
100
AcDbDimStyleTableRecord
  2
Standard
 70
0
  0
ENDTAB
`);const u=this.emitSymbolTableHeader("BLOCK_RECORD",3);this.m_modelSpaceHandle=this.nextHandle();const _=this.nextHandle(),E=this.nextHandle();this.m_dxfLayouts=[],this.m_dxfLayouts.push({name:"Model",blockName:"*Model_Space",blockRecordHandle:this.m_modelSpaceHandle,layoutHandle:this.nextHandle(),isPaperSpace:!1}),this.m_dxfLayouts.push({name:"Layout1",blockName:"*Paper_Space",blockRecordHandle:_,layoutHandle:this.nextHandle(),isPaperSpace:!0}),this.m_dxfLayouts.push({name:"Layout2",blockName:"*Paper_Space0",blockRecordHandle:E,layoutHandle:this.nextHandle(),isPaperSpace:!0}),this.m_namedObjectDictHandle=this.nextHandle(),this.m_layoutDictHandle=this.nextHandle();for(const d of this.m_dxfLayouts)this.emit(`  0
BLOCK_RECORD
  5
${d.blockRecordHandle}
330
${u}
100
AcDbSymbolTableRecord
100
AcDbBlockTableRecord
  2
${d.blockName}
340
${d.layoutHandle}
 70
0
280
1
281
0
`);this.emit(`  0
ENDTAB
  0
ENDSEC
`),this.emit(`  0
SECTION
  2
BLOCKS
`);for(const d of this.m_dxfLayouts){const f=this.nextHandle(),T=this.nextHandle(),x=d.isPaperSpace?` 67
1
`:"";this.emit(`  0
BLOCK
  5
${T}
330
${d.blockRecordHandle}
100
AcDbEntity
${x}  8
0
100
AcDbBlockBegin
  2
${d.blockName}
 70
0
 10
0.0
 20
0.0
 30
0.0
  3
${d.blockName}
  1

  0
ENDBLK
  5
${f}
330
${d.blockRecordHandle}
100
AcDbEntity
${x}  8
0
100
AcDbBlockEnd
`)}return this.emit(`  0
ENDSEC
`),this.emit(`  0
SECTION
  2
ENTITIES
`),!0}writeObjectsSection(){const t=this.nextHandle();this.emit(`  0
SECTION
  2
OBJECTS
  0
DICTIONARY
  5
${this.m_namedObjectDictHandle}
330
0
100
AcDbDictionary
281
1
  3
ACAD_GROUP
350
${t}
  3
ACAD_LAYOUT
350
${this.m_layoutDictHandle}
  3
ACAD_PLOTSTYLENAME
350
${this.m_plotStyleNameDictHandle}
`),this.emit(`  0
DICTIONARY
  5
${t}
330
${this.m_namedObjectDictHandle}
100
AcDbDictionary
281
1
`),this.emit(`  0
ACDBDICTIONARYWDFLT
  5
${this.m_plotStyleNameDictHandle}
330
${this.m_namedObjectDictHandle}
100
AcDbDictionary
281
1
  3
Normal
350
${this.m_plotStyleNormalHandle}
100
AcDbDictionaryWithDefault
340
${this.m_plotStyleNormalHandle}
`),this.emit(`  0
ACDBPLACEHOLDER
  5
${this.m_plotStyleNormalHandle}
330
${this.m_plotStyleNameDictHandle}
`),this.emit(`  0
DICTIONARY
  5
${this.m_layoutDictHandle}
330
${this.m_namedObjectDictHandle}
100
AcDbDictionary
281
1
`);for(const e of this.m_dxfLayouts)this.emit(`  3
${e.name}
350
${e.layoutHandle}
`);for(let e=0;e<this.m_dxfLayouts.length;++e){const s=this.m_dxfLayouts[e],i=s.isPaperSpace?0:Qe;this.emit(`  0
LAYOUT
  5
${s.layoutHandle}
330
${this.m_layoutDictHandle}
100
AcDbPlotSettings
  1

  2
none_device
  4
${Ze}
  6

 40
0.0
 41
0.0
 42
0.0
 43
0.0
 44
${ie.toFixed(1)}
 45
${ne.toFixed(1)}
 46
0.0
 47
0.0
 48
0.0
 49
0.0
140
0.0
141
0.0
142
1.0
143
1.0
 70
${i}
 72
1
 73
0
 74
5
  7

 75
16
 76
0
 77
2
 78
300
147
1.0
148
0.0
149
0.0
100
AcDbLayout
  1
${s.name}
 70
1
 71
${e}
 10
0.0
 20
0.0
 11
${ie.toFixed(1)}
 21
${ne.toFixed(1)}
 12
0.0
 22
0.0
 32
0.0
 14
1e+20
 24
1e+20
 34
1e+20
 15
-1e+20
 25
-1e+20
 35
-1e+20
146
0.0
 13
0.0
 23
0.0
 33
0.0
 16
1.0
 26
0.0
 36
0.0
 17
0.0
 27
1.0
 37
0.0
 76
0
330
${s.blockRecordHandle}
`)}this.emit(`  0
ENDSEC
`)}EndPlot(){return this.emit(`  0
ENDSEC
`),this.writeObjectsSection(),this.emit(`  0
EOF
`),!0}PenTo(t,e){if(e==="Z")return;const s=this.userToDeviceCoordinates(t),i=this.userToDeviceCoordinates(this.m_penLastpos);if((this.m_penLastpos.x!==t.x||this.m_penLastpos.y!==t.y)&&e==="D"){const n=this.GetCurrentLayerName(C.Current_Layer_Name),r=Je(this.m_currentLineType);this.emit(`  0
LINE
  5
${this.nextHandle()}
330
${this.m_modelSpaceHandle}
100
AcDbEntity
  8
${n}
  6
${r}
100
AcDbLine
 10
${P(i.x)}
 20
${P(i.y)}
 30
0
 11
${P(s.x)}
 21
${P(s.y)}
 31
0
`)}this.m_penLastpos=t}Rect(t,e,s,i,n=0){if(n>0)throw new Error("DXF Rect with a corner radius is not ported (needs SHAPE_RECT::SetRadius)");if(t.x!==e.x||t.y!==e.y)this.MoveTo(t),this.LineTo({x:t.x,y:e.y}),this.LineTo({x:e.x,y:e.y}),this.LineTo({x:e.x,y:t.y}),this.FinishTo({x:t.x,y:t.y});else{const r=this.GetCurrentLayerName(C.Current_Layer_Name),o=this.userToDeviceCoordinates(t);this.emitEntityHandle("POINT","AcDbPoint",r),this.emit(` 10
${P(o.x)}
 20
${P(o.y)}
 30
0
`)}}Circle(t,e,s,i){const n=this.userToDeviceSize(Math.trunc(e/2)),r=this.userToDeviceCoordinates(t),o=this.GetCurrentLayerName(C.Current_Layer_Name);if(n>0){if(s===b.NO_FILL)this.emitEntityHandle("CIRCLE","AcDbCircle",o),this.emit(` 10
${P(r.x)}
 20
${P(r.y)}
 30
0
 40
${P(n)}
`);else if(s===b.FILLED_SHAPE){const h=n*.5,l=this.emitEntityHandle("POLYLINE","AcDb2dPolyline",o),a=P(n);this.emit(` 66
1
 10
0
 20
0
 30
0
 70
1
 40
${a}
 41
${a}
`);for(const m of[-h,h])this.emitEntityHandle("VERTEX","AcDbVertex",o,l),this.emit(`100
AcDb2dVertex
 10
${P(r.x+m)}
 20
${P(r.y)}
 30
0
 42
1.0
`);this.emitEntityHandle("SEQEND",null,o,l)}}else this.emitEntityHandle("POINT","AcDbPoint",o),this.emit(` 10
${P(r.x)}
 20
${P(r.y)}
 30
0
`)}PlotPoly(t,e,s,i){if(t.length<=1)return;const n=t.length-1;if(s<=0||e===b.NO_FILL){this.MoveTo(t[0]);for(let r=1;r<t.length;r++)this.LineTo(t[r]);e!==b.NO_FILL&&(t[n].x!==t[0].x||t[n].y!==t[0].y)&&this.LineTo(t[0]),this.PenFinish();return}throw new Error("DXF PlotPoly with a thick filled outline is not ported (needs TransformOvalToPolygon)")}Arc(t,e,s,i,n,r){if(i<=0)return;let o=e.negate(),h=o.sub(s);h.lt(o)&&([o,h]=[h,o]);const l=this.userToDeviceCoordinates({x:Math.trunc(t.x),y:Math.trunc(t.y)}),a=this.userToDeviceSize(i),m=this.GetCurrentLayerName(C.Current_Layer_Name);this.emitEntityHandle("ARC","AcDbCircle",m),this.emit(` 10
${P(l.x)}
 20
${P(l.y)}
 30
0
 40
${P(a)}
100
AcDbArc
 50
${Rt(o.AsDegrees())}
 51
${Rt(h.AsDegrees())}
`)}ThickSegment(t,e,s,i){if(i&&i.GetDXFPlotMode()===_t.SKETCH)throw new Error("DXF ThickSegment in SKETCH mode is not ported (needs TransformOvalToPolygon)");this.MoveTo(t),this.FinishTo(e)}ThickArc(t,e,s,i,n,r){if(r&&r.GetDXFPlotMode()===_t.SKETCH){const o=Math.trunc(n/2);this.Arc(t,e,s,i-o,b.NO_FILL,w),this.Arc(t,e,s,i+o,b.NO_FILL,w)}else this.Arc(t,e,s,i,b.NO_FILL,w)}ThickRect(t,e,s,i){if(i&&i.GetDXFPlotMode()===_t.SKETCH){const n=Math.trunc(s/2),r={x:t.x-n,y:t.y-n},o={x:e.x+n,y:e.y+n};this.Rect(r,o,b.NO_FILL,w,0),r.x+=s,r.y+=s,o.x-=s,o.y-=s,this.Rect(r,o,b.NO_FILL,w,0)}else this.Rect(t,e,b.NO_FILL,w,0)}ThickCircle(t,e,s,i){i&&i.GetDXFPlotMode()===_t.SKETCH?(this.Circle(t,e-s,b.NO_FILL,w),this.Circle(t,e+s,b.NO_FILL,w)):this.Circle(t,e,b.NO_FILL,w)}FilledCircle(t,e,s){s&&s.GetDXFPlotMode()===_t.SKETCH?this.Circle(t,e,b.NO_FILL,w):this.Circle(t,e,b.FILLED_SHAPE,0)}FlashPadCircle(t,e,s){this.Circle(t,e,b.NO_FILL,w)}FlashPadOval(t,e,s,i){const n={x:e.x,y:e.y};let r=s;n.x>n.y&&([n.x,n.y]=[n.y,n.x],r=r.add(lt)),this.ThickOval(t,n,r,w,i)}FlashPadRect(t,e,s,i){const n={x:Math.trunc(e.x/2),y:Math.trunc(e.y/2)};if(n.x<0&&(n.x=0),n.y<0&&(n.y=0),n.x===0){const o=D({x:t.x,y:t.y-n.y},t,s),h=D({x:t.x,y:t.y+n.y},t,s);this.MoveTo(o),this.FinishTo(h);return}if(n.y===0){const o=D({x:t.x-n.x,y:t.y},t,s),h=D({x:t.x+n.x,y:t.y},t,s);this.MoveTo(o),this.FinishTo(h);return}const r=D({x:t.x-n.x,y:t.y-n.y},t,s);this.MoveTo(r),this.LineTo(D({x:t.x-n.x,y:t.y+n.y},t,s)),this.LineTo(D({x:t.x+n.x,y:t.y+n.y},t,s)),this.LineTo(D({x:t.x+n.x,y:t.y-n.y},t,s)),this.FinishTo(r)}FlashPadRoundRect(t,e,s,i,n){const r=new Ee;kt(r,t,e,i,s,0,0,0,this.GetPlotterArcHighDef(),wt.ERROR_INSIDE);const o=r.Outline(0);this.MoveTo({x:o.CPoint(0).x,y:o.CPoint(0).y});for(let h=1;h<o.PointCount();++h)this.LineTo({x:o.CPoint(h).x,y:o.CPoint(h).y});this.FinishTo({x:o.CPoint(0).x,y:o.CPoint(0).y})}FlashPadCustom(t,e,s,i,n){for(let r=0;r<i.OutlineCount();++r){const o=i.Outline(r);this.MoveTo({x:o.CPoint(0).x,y:o.CPoint(0).y});for(let h=1;h<o.PointCount();++h)this.LineTo({x:o.CPoint(h).x,y:o.CPoint(h).y});this.FinishTo({x:o.CPoint(0).x,y:o.CPoint(0).y})}}FlashPadTrapez(t,e,s,i){const n=[];for(let r=0;r<4;r++){const o=D(e[r],s);n.push({x:o.x+t.x,y:o.y+t.y})}this.MoveTo(n[0]),this.LineTo(n[1]),this.LineTo(n[2]),this.LineTo(n[3]),this.FinishTo(n[0])}FlashRegularPolygon(t,e,s,i,n){}Text(t,e,s,i,n,r,o,h,l,a,m,u,_,E){let d=m;d&&!s.includes(`
`)&&(d=!1);const f=s.includes("^{")||s.includes("_{");if(this.m_textAsLines||re(s)||d||f)super.Text(t,e,s,i,n,r,o,h,l,a,d,u,_,E);else{const T={m_Size:{x:0,y:0},m_Halign:r,m_Valign:o,m_StrokeWidth:h,m_Angle:i,m_Italic:l,m_Bold:a,m_Mirrored:n.x<0,m_Multiline:!1};this.plotOneLineOfText(t,e,s,T)}}PlotText(t,e,s,i,n=null,r,o){const h={...i};h.m_Multiline&&!s.includes(`
`)&&(h.m_Multiline=!1);const l=s.includes("^{")||s.includes("_{");this.m_textAsLines||re(s)||h.m_Multiline||l?super.PlotText(t,e,s,i,n,r,o):this.plotOneLineOfText(t,e,s,h)}plotOneLineOfText(t,e,s,i){const n=this.userToDeviceCoordinates(t);this.SetColor(e);const r=this.GetCurrentLayerName(C.Current_Layer_Name),o=this.userToDeviceSizeV(i.m_Size);let h=0,l=0;switch(i.m_Halign){case mt.GR_TEXT_H_ALIGN_LEFT:h=0;break;case mt.GR_TEXT_H_ALIGN_CENTER:h=1;break;case mt.GR_TEXT_H_ALIGN_RIGHT:h=2;break}switch(i.m_Valign){case j.GR_TEXT_V_ALIGN_TOP:l=3;break;case j.GR_TEXT_V_ALIGN_CENTER:l=2;break;case j.GR_TEXT_V_ALIGN_BOTTOM:l=1;break}let a="KICAD";i.m_Bold?i.m_Italic?a="KICADBI":a="KICADB":i.m_Italic&&(a="KICADI"),this.emitEntityHandle("TEXT","AcDbText",r),this.emit(` 10
${P(n.x)}
 20
${P(n.y)}
 30
0
 40
${P(o.y)}
`),this.emit(`  1
`),ss(s,m=>this.putLatin1(m),m=>this.emit(m)),this.emit(`
`),this.emit(` 50
${Rt(i.m_Angle.AsDegrees())}
 41
${P(Math.abs(o.x/o.y))}
 51
${Rt(i.m_Italic?Zt:0)}
  7
${a}
 71
${i.m_Mirrored?2:0}
 72
${h}
 11
${P(n.x)}
 21
${P(n.y)}
 31
0
100
AcDbText
 73
${l}
`)}}function re(c){for(let t=0;t<c.length;t++)if(c.charCodeAt(t)>255)return!0;return!1}function ss(c,t,e){let s=0,i=-1;for(let n=0;n<c.length;n++){const r=c.charCodeAt(n);if(r>255)t(63);else{if(c[n]==="~"&&n+1<c.length&&c[n+1]==="{"){e("%%o"),i=s,n++;continue}else if(c[n]==="{")s++;else if(c[n]==="}"&&(s>0&&s--,s===i)){e("%%O"),i=-1;continue}t(r)}}}const xe=new TextEncoder,Dt=(c,t)=>c.toString(16).toUpperCase().padStart(t,"0");function is(c){if(c<=65535)return Dt(c,4);if(c<=1114111){const t=c-65536,e=55296+(t>>10),s=56320+(t&1023);return`${Dt(e,4)}${Dt(s,4)}`}return"003F"}function ns(c){const t="ABCDEFGHIJKLMNOPQRSTUVWXYZ",e=["A","A","A","A","A","A"];let s=c;for(let i=5;i>=0;--i)e[i]=t[s%26],s=Math.trunc(s/26);return e.join("")}function Y(c,t){return t===0?0:c*1e3/t}function rs(c){const t=Math.floor(c),e=c-t;return e>.5?t+1:e<.5||t%2===0?t:t+1}class dt{constructor(t,e){var i;this.m_widths=[],this.m_cidToGid=[],this.m_cidToUnicode=[],this.m_glyphMap=new Map,this.m_unitsPerEm=1e3,this.m_ascent=0,this.m_descent=0,this.m_capHeight=0,this.m_italicAngle=0,this.m_stemV=80,this.m_bboxMinX=0,this.m_bboxMinY=0,this.m_bboxMaxX=0,this.m_bboxMaxY=0,this.m_flags=32,this.m_fontData=new Uint8Array(0),this.m_fontDataLoaded=!1,this.m_nextCID=1,this.m_fontFileHandle=-1,this.m_fontDescriptorHandle=-1,this.m_cidFontHandle=-1,this.m_cidMapHandle=-1,this.m_toUnicodeHandle=-1,this.m_fontHandle=-1,this.m_font=t,this.m_resourceName=dt.makeResourceName(e),this.m_baseFontName=dt.makeSubsetName(t,e);const s=t?((i=t.GetFace())==null?void 0:i.face)??null:null;if(s){s.unitsPerEm>0&&(this.m_unitsPerEm=s.unitsPerEm);const n=s.bbox??{xMin:0,yMin:0,xMax:0,yMax:0};this.m_ascent=Y(s.ascender,this.m_unitsPerEm),this.m_descent=Y(s.descender,this.m_unitsPerEm),this.m_capHeight=Y(n.yMax,this.m_unitsPerEm),this.m_bboxMinX=Y(n.xMin,this.m_unitsPerEm),this.m_bboxMinY=Y(n.yMin,this.m_unitsPerEm),this.m_bboxMaxX=Y(n.xMax,this.m_unitsPerEm),this.m_bboxMaxY=Y(n.yMax,this.m_unitsPerEm),s.isItalic?this.m_italicAngle=-12:t.IsItalic()&&(this.m_italicAngle=-12),t.IsBold()&&(this.m_stemV=140),s.isFixedPitch&&(this.m_flags|=1),t.IsItalic()&&(this.m_flags|=64)}this.m_widths=[0],this.m_cidToGid=[0],this.m_cidToUnicode=[[]]}HasGlyphs(){return this.m_nextCID>1}ensureNotdef(){this.m_widths.length===0&&(this.m_widths=[0],this.m_cidToGid=[0],this.m_cidToUnicode=[[]])}EnsureGlyph(t,e){var l;if(t===0)return 0;const s=`${t}:${e.join(",")}`,i=this.m_glyphMap.get(s);if(i!==void 0)return i;this.ensureNotdef();const n=this.m_font?((l=this.m_font.GetFace())==null?void 0:l.face)??null:null;if(!n)return 0;const r=n.advance?n.advance(t):0,o=Y(r,this.m_unitsPerEm),h=this.m_nextCID++;for(;this.m_widths.length<=h;)this.m_widths.push(0);for(;this.m_cidToGid.length<=h;)this.m_cidToGid.push(0);for(;this.m_cidToUnicode.length<=h;)this.m_cidToUnicode.push([]);return this.m_widths[h]=o,this.m_cidToGid[h]=t&65535,this.m_cidToUnicode[h]=[...e],this.m_glyphMap.set(s,h),h}FontFileData(){var t;if(!this.m_fontDataLoaded){if(this.m_fontDataLoaded=!0,!this.m_font)return this.m_fontData;const e=(t=this.m_font.GetFace())==null?void 0:t.face.fontData;e&&e.length>0&&(this.m_fontData=e)}return this.m_fontData}BuildWidthsArray(){if(this.m_nextCID<=1)return"[]";const t=.0072*2.25;let e="[ 1 [";for(let s=1;s<this.m_nextCID;++s){const i=this.m_widths[s];let n=0;n=rs(i/t),e+=` ${n}`}return e+=" ] ]",e}BuildToUnicodeCMap(){if(this.m_nextCID<=1)return"";let t="";const e=`${this.m_baseFontName}_ToUnicode`;t+=`/CIDInit /ProcSet findresource begin
`,t+=`12 dict begin
`,t+=`begincmap
`,t+=`/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> def
`,t+=`/CMapName /${e} def
`,t+=`/CMapType 2 def
`,t+=`1 begincodespacerange
`,t+=`<0000> <FFFF>
`,t+=`endcodespacerange
`;let s=0;for(let i=1;i<this.m_nextCID;++i)this.m_cidToUnicode[i].length>0&&++s;t+=`${s} beginbfchar
`;for(let i=1;i<this.m_nextCID;++i){const n=this.m_cidToUnicode[i];if(n.length!==0){t+=`<${Dt(i,4)}> <`;for(const r of n)t+=is(r);t+=`>
`}}return t+=`endbfchar
`,t+=`endcmap
`,t+=`CMapName currentdict /CMap defineresource pop
`,t+=`end
`,t+=`end
`,t}BuildCIDToGIDStream(){if(this.m_nextCID===0)return new Uint8Array(0);const t=new Uint8Array(this.m_nextCID*2);for(let e=0;e<this.m_nextCID;++e){const s=e<this.m_cidToGid.length?this.m_cidToGid[e]:0;t[e*2]=s>>8&255,t[e*2+1]=s&255}return t}ResourceName(){return this.m_resourceName}BaseFontName(){return this.m_baseFontName}Widths(){return this.m_widths}CIDToGID(){return this.m_cidToGid}CIDToUnicode(){return this.m_cidToUnicode}UnitsPerEm(){return this.m_unitsPerEm}Ascent(){return this.m_ascent}Descent(){return this.m_descent}CapHeight(){return this.m_capHeight}ItalicAngle(){return this.m_italicAngle}StemV(){return this.m_stemV}BBoxMinX(){return this.m_bboxMinX}BBoxMinY(){return this.m_bboxMinY}BBoxMaxX(){return this.m_bboxMaxX}BBoxMaxY(){return this.m_bboxMaxY}Flags(){return this.m_flags}SetFontFileHandle(t){this.m_fontFileHandle=t}FontFileHandle(){return this.m_fontFileHandle}SetFontDescriptorHandle(t){this.m_fontDescriptorHandle=t}FontDescriptorHandle(){return this.m_fontDescriptorHandle}SetCIDFontHandle(t){this.m_cidFontHandle=t}CIDFontHandle(){return this.m_cidFontHandle}SetCIDMapHandle(t){this.m_cidMapHandle=t}CIDMapHandle(){return this.m_cidMapHandle}SetToUnicodeHandle(t){this.m_toUnicodeHandle=t}ToUnicodeHandle(){return this.m_toUnicodeHandle}SetFontHandle(t){this.m_fontHandle=t}FontHandle(){return this.m_fontHandle}Font(){return this.m_font}ForceSyntheticStyle(t,e,s){t&&(this.m_flags|=1),e&&(this.m_flags|=64),e&&(this.m_italicAngle=s),t&&this.m_stemV<140&&(this.m_stemV=140)}static makeResourceName(t){return`/KiCadOutline${t}`}static sanitizeFontName(t){let e="";for(const s of xe.encode(t)){const i=String.fromCharCode(s);e+=/[A-Za-z0-9]/.test(i)?i:"-"}return e===""&&(e="Font"),e}static makeSubsetName(t,e){const s=ns(e),i=t?dt.sanitizeFontName(t.GetName()):"Font";return`${s}+${i}`}}function os(c){return Array.from(new TextDecoder().decode(c),t=>t.codePointAt(0))}class hs{constructor(){this.m_subsets=[],this.m_fontRank=new Map,this.m_nextSubsetIndex=0}Reset(){this.m_subsets=[],this.m_fontRank=new Map,this.m_nextSubsetIndex=0}ensureSubset(t,e,s){var d;if(!t)return null;const i=this.m_subsets.find(f=>f.font===t&&f.italic===e&&f.bold===s);if(i)return i.subset;const n=new dt(t,this.m_nextSubsetIndex++);let r=!1,o=!1;const h=(d=t.GetFace())==null?void 0:d.face;h&&(r=h.isItalic,o=h.isBold);const l=e&&!r,a=s&&!o;if(l||a){const f=-Math.atan(Ut)*180/Math.PI;n.ForceSyntheticStyle(a,l,f)}this.m_fontRank.has(t)||this.m_fontRank.set(t,this.m_fontRank.size);const m=f=>this.m_fontRank.get(f),u={font:t,italic:e,bold:s,subset:n},_=(f,T)=>m(f.font)!==m(T.font)?m(f.font)<m(T.font):f.italic!==T.italic?!f.italic:!f.bold&&T.bold;let E=0;for(;E<this.m_subsets.length&&_(this.m_subsets[E],u);)E++;return this.m_subsets.splice(E,0,u),n}EncodeString(t,e,s,i,n){var _;if(!e)return;const r=e.GetEmbeddingPermission();if(r!==jt.INSTALLABLE&&r!==jt.EDITABLE)return;const o=this.ensureSubset(e,s,i);if(!o)return;const h=(_=e.GetFace())==null?void 0:_.face;if(!h)return;const l=xe.encode(t),a=h.shape(t);if(a.length===0)return;const m={m_subset:o,m_bytes:[],m_glyphs:[]};let u=!1;for(let E=0;E<a.length;++E){const d=a[E].id;let f=a[E].cluster??0,T=E+1<a.length?a[E+1].cluster??0:l.length;T<f&&([f,T]=[T,f]);const x=os(l.subarray(f,T));x.length===0&&x.push(0);const y=o.EnsureGlyph(d,x);y!==0&&(u=!0),m.m_bytes.push(y>>8&255),m.m_bytes.push(y&255);const R=o.UnitsPerEm();m.m_glyphs.push({cid:y,xAdvance:Y(a[E].xAdvance,R),yAdvance:Y(a[E].yAdvance,R),xOffset:Y(a[E].xOffset??0,R),yOffset:Y(a[E].yOffset??0,R)})}u&&m.m_bytes.length>0&&n.push(m)}AllSubsets(){return this.m_subsets.map(t=>t.subset)}}const oe=256,ft=(c,t)=>c.toString(16).toUpperCase().padStart(t,"0");function ls(c){if(c<=65535)return ft(c,4);if(c<=1114111){const t=c-65536,e=55296+(t>>10),s=56320+(t&1023);return`${ft(e,4)}${ft(s,4)}`}return"003F"}class cs{constructor(t,e,s,i,n,r,o){this.m_unicodeToCode=new Map,this.m_glyphs=[],this.m_widths=new Array(oe).fill(0),this.m_nextCode=1,this.m_lastCode=0,this.m_charProcsHandle=-1,this.m_fontHandle=-1,this.m_toUnicodeHandle=-1,this.m_font=t,this.m_unitsPerEm=e,this.m_resourceName=`/KiCadStroke${s}`,this.m_cmapName=`KiCadStrokeCMap${s}`,this.m_isBold=i,this.m_isItalic=n,this.m_strokeWidthFactor=r,this.m_aspectRatio=o,this.m_glyphs.push({m_unicode:0,m_code:0,m_glyphIndex:-1,m_name:".notdef",m_stream:"",m_width:0,m_minX:0,m_minY:0,m_maxX:0,m_maxY:0,m_charProcHandle:-1}),this.m_bboxMinX=0,this.m_bboxMinY=0,this.m_bboxMaxX=0,this.m_bboxMaxY=0}buildGlyphStream(t){if(!t)return"";let e="";const s=this.m_unitsPerEm*this.m_aspectRatio,i=this.m_unitsPerEm,n=this.m_unitsPerEm*this.m_strokeWidthFactor;e+=`${I(n,3)} w 1 J 1 j `;const r=tt.GetCfg();for(const o of t.strokes){let h=!0;for(const l of o){const a=(l.x+r.m_PDFStrokeFontXOffset)*s;let m=l.y*i;m=-m,m+=r.m_PDFStrokeFontYOffset*i,h?(e+=`${I(a,3)} ${I(m,3)} m `,h=!1):e+=`${I(a,3)} ${I(m,3)} l `}o.length>0&&(e+="S ")}return e}Contains(t){return this.m_unicodeToCode.has(t)}EnsureGlyph(t){const e=this.m_unicodeToCode.get(t);if(e!==void 0)return e;if(this.IsFull())return-1;const s=this.glyphIndexForUnicode(t),i=this.m_nextCode++;this.m_lastCode=Math.max(this.m_lastCode,i);let n=null,r={x:0,y:0},o={x:0,y:0};if(this.m_font){n=this.m_font.GetGlyph(s);const d=this.m_font.GetGlyphBoundingBox(s);r=d.GetOrigin(),o=d.GetSize()}const h=this.m_unitsPerEm*this.m_aspectRatio,l=this.m_unitsPerEm,a={m_unicode:t,m_code:i,m_glyphIndex:s,m_name:this.makeGlyphName(i),m_stream:"",m_width:o.x*h,m_minX:r.x*h,m_minY:r.y*l,m_maxX:(r.x+o.x)*h,m_maxY:(r.y+o.y)*l,m_charProcHandle:-1};{const d=-a.m_maxY,f=-a.m_minY;a.m_minY=d,a.m_maxY=f;const T=tt.GetCfg().m_PDFStrokeFontYOffset*l;a.m_minY+=T,a.m_maxY+=T}const m=tt.GetCfg().m_PDFStrokeFontXOffset*h;a.m_minX+=m,a.m_maxX+=m;const u=this.m_unitsPerEm*this.m_strokeWidthFactor/2;a.m_minX-=u,a.m_minY-=u,a.m_maxX+=u,a.m_maxY+=u;let _=tt.GetCfg().m_PDFStrokeFontKerningFactor;_<=0&&(_=1);const E=this.buildGlyphStream(n);return a.m_width=o.x*h*_,a.m_stream=`${I(a.m_width,3)} 0 ${I(a.m_minX,3)} ${I(a.m_minY,3)} ${I(a.m_maxX,3)} ${I(a.m_maxY,3)} d1 ${E}`,this.m_widths[i]=a.m_width,this.m_bboxMinX=Math.min(this.m_bboxMinX,a.m_minX),this.m_bboxMinY=Math.min(this.m_bboxMinY,a.m_minY),this.m_bboxMaxX=Math.max(this.m_bboxMaxX,a.m_maxX),this.m_bboxMaxY=Math.max(this.m_bboxMaxY,a.m_maxY),this.m_glyphs.push(a),this.m_unicodeToCode.set(t,i),i}CodeForGlyph(t){return this.m_unicodeToCode.get(t)??-1}IsFull(){return this.m_nextCode>=oe}GlyphCount(){return this.m_glyphs.length}FirstChar(){return 0}LastChar(){return Math.max(0,this.m_lastCode)}UnitsPerEm(){return this.m_unitsPerEm}FontBBoxMinX(){return this.m_bboxMinX}FontBBoxMinY(){return this.m_bboxMinY}FontBBoxMaxX(){return this.m_bboxMaxX}FontBBoxMaxY(){return this.m_bboxMaxY}ResourceName(){return this.m_resourceName}CMapName(){return this.m_cmapName}IsBold(){return this.m_isBold}IsItalic(){return this.m_isItalic}Glyphs(){return this.m_glyphs}Widths(){return this.m_widths}BuildDifferencesArray(){const t=this.FirstChar(),e=this.LastChar();let s=`[ ${t} `;for(let i=t;i<=e;++i){const n=this.glyphForCode(i);n?s+=`/${n.m_name} `:s+="/.notdef "}return s+="]",s}BuildWidthsArray(){const t=this.FirstChar(),e=this.LastChar();let s="[";for(let i=t;i<=e;++i)s+=` ${pe(this.m_widths[i])}`;return s+=" ]",s}BuildToUnicodeCMap(){let t=0;for(const s of this.m_glyphs)s.m_code!==0&&++t;let e="";e+=`/CIDInit /ProcSet findresource begin
`,e+=`12 dict begin
`,e+=`begincmap
`,e+=`/CIDSystemInfo << /Registry (KiCad) /Ordering (StrokeFont) /Supplement 0 >> def
`,e+=`/CMapName /${this.m_cmapName} def
`,e+=`/CMapType 2 def
`,e+=`1 begincodespacerange
`,e+=`<00> <FF>
`,e+=`endcodespacerange
`,e+=`${t} beginbfchar
`;for(const s of this.m_glyphs)s.m_code!==0&&(e+=`<${ft(s.m_code,2)}> <${ls(s.m_unicode)}>
`);return e+=`endbfchar
`,e+=`endcmap
`,e+=`CMapName currentdict /CMap defineresource pop
`,e+=`end
`,e+=`end
`,e}SetCharProcsHandle(t){this.m_charProcsHandle=t}CharProcsHandle(){return this.m_charProcsHandle}SetFontHandle(t){this.m_fontHandle=t}FontHandle(){return this.m_fontHandle}SetToUnicodeHandle(t){this.m_toUnicodeHandle=t}ToUnicodeHandle(){return this.m_toUnicodeHandle}glyphIndexForUnicode(t){const e=t,s=31;if(e<32)return s;const i=e-32,n=this.m_font?this.m_font.GetGlyphCount():0;return i<0||i>=n?s:i}makeGlyphName(t){return`g${ft(t,2)}`}glyphForCode(t){for(const e of this.m_glyphs)if(e.m_code===t)return e;return null}}function as(c,t){for(let e=0;e<c.length;e++){const s=Number(c[e]),i=Number(t[e]);if(s!==i)return s<i?-1:1}return 0}class Wt{constructor(){this.m_unitsPerEm=1e3,this.m_nextSubsetIndex=0,this.m_styleGroups=[],this.m_font=Vt.LoadFont(""),this.Reset()}Reset(){this.m_styleGroups=[],this.m_nextSubsetIndex=0,this.m_font||(this.m_font=Vt.LoadFont(""))}static styleKey(t,e,s,i,n){const r=Math.abs(s),o=Math.abs(i),h=r>0?Math.abs(n):0;return[t,e,r,o,h]}group(t){let e=0;for(;e<this.m_styleGroups.length;e++){const i=as(this.m_styleGroups[e].key,t);if(i===0)return this.m_styleGroups[e].subsets;if(i>0)break}const s={key:t,subsets:[]};return this.m_styleGroups.splice(e,0,s),s.subsets}EncodeString(t,e,s,i,n,r=!1,o=!1){if(e.length=0,t==="")return;let h=null,l=[];for(const a of t){const m=a.codePointAt(0),u=this.ensureSubsetForGlyph(m,s,i,n,r,o);if(!u)continue;const _=u.EnsureGlyph(m);_<0||(u!==h&&(l.length>0&&h&&e.push({m_subset:h,m_bytes:Uint8Array.from(l),m_bold:r,m_italic:o}),h=u,l=[]),l.push(_))}l.length>0&&h&&e.push({m_subset:h,m_bytes:Uint8Array.from(l),m_bold:r,m_italic:o})}ensureSubsetForGlyph(t,e,s,i,n,r){const o=Math.abs(e),h=Math.abs(s),l=Math.abs(i);let a;if(o>0&&l>0)a=o/l;else if(a=tt.GetCfg().m_PDFStrokeFontWidthFactor,a<=0&&(a=.04),n){let f=tt.GetCfg().m_PDFStrokeFontBoldMultiplier;f<1&&(f=1),a*=f}let m=1;l>0&&h>0&&(m=h/l);const u=Wt.styleKey(n,r,e,s,i),_=this.group(u);for(const f of _)if(f.Contains(t))return f;for(const f of _)if(!f.IsFull()&&f.EnsureGlyph(t)>=0)return f;const E=this.m_nextSubsetIndex++,d=new cs(this.m_font,this.m_unitsPerEm,E,n,r,a,m);return d.EnsureGlyph(t),_.push(d),d}AllSubsets(){const t=[];for(const{subsets:e}of this.m_styleGroups)for(const s of e)t.push(s);return t}}function zs(c={}){const t=Me(c);return t.SetBackgroundColor(c.backgroundColor??Te),t}const he=c=>Math.sign(c)*Math.round(Math.abs(c)),le=c=>c.toString(16).toUpperCase().padStart(2,"0"),ce=6;function ms(c,t){const e=c<0,s=String(Math.abs(c)).padStart(e?t-1:t,"0");return e?`-${s}`:s}function us(c){return{r:Math.trunc(c.r*255+.5)&255,g:Math.trunc(c.g*255+.5)&255,b:Math.trunc(c.b*255+.5)&255}}function _s(c){return c.startsWith("#")?c.slice(1):null}function Mt(c){if(!c.startsWith("file://"))return c;let t=c.slice(7);return t=t.replaceAll("\\","/"),t=t.replaceAll(":",""),t.length>0&&t[0]!=="/"&&(t=`/${t}`),`file://${t}`}function U(c){let t="";for(const e of c){const s=e.codePointAt(0);s>=127||e==="'"||e==='"'||e==="\\"||e==="("||e===")"?t+=`\\u${s.toString(16).toUpperCase().padStart(4,"0")}`:t+=e}return t}function z(c){let t=!0;for(const s of c)if(s.codePointAt(0)>=127){t=!1;break}if(t){let s="(";for(const i of c)(i==="("||i===")"||i==="\\")&&(s+="\\"),s+=i;return`${s})`}let e="<FEFF";for(const s of c)e+=s.codePointAt(0).toString(16).toUpperCase().padStart(4,"0");return`${e}>`}function ds(c){let t="(";for(const e of c)e===40||e===41||e===92?t+=`\\${String.fromCharCode(e)}`:e<32||e>126?t+=`\\${e.toString(8).padStart(3,"0")}`:t+=String.fromCharCode(e);return`${t})`}function fs(c){const t=(e,s=2)=>String(e).padStart(s,"0");return`D:${t(c.getFullYear(),4)}:${t(c.getMonth()+1)}:${t(c.getDate())}:${t(c.getHours())}:${t(c.getMinutes())}:${t(c.getSeconds())}`}const Es=`
function ShM(aEntries) {
    var aParams = [];
    for (var i = 0; i < aEntries.length; ++i) {
        aParams.push({
            cName: aEntries[i][0],
            cReturn: aEntries[i].length > 1 ? aEntries[i][1] : ''
        })
    }

    var cChoice = app.popUpMenuEx.apply(app, aParams);
    if (cChoice == null || cChoice == '') return;

    if (cChoice.substring(0, 1) == '#') {
        this.pageNum = parseInt(cChoice.slice(1));
        return;
    }

    // Fallback: some viewers return cName instead of cReturn
    var url = cChoice;
    if (url.substring(0, 4) != 'http' && url.substring(0, 4) != 'file') {
        var idx = url.indexOf('http');
        if (idx < 0) idx = url.indexOf('file:');
        if (idx >= 0) url = url.substring(idx);
        else return;
    }

    if (url.substring(0, 8) == 'file:///') app.openDoc(url.substring(7));
    else if (url.substring(0, 7) == 'file://') app.openDoc('//' + url.substring(7));
    else app.launchURL(url);
}
`,ae=c=>/^[A-Za-z]$/.test(c),Ct=(c=-1,t="",e=-1)=>({actionHandle:c,title:t,entryHandle:e,children:[]});class Ts extends Ve{constructor(t,e,s={}){super(),this.m_deflate=e,this.m_pageTreeHandle=0,this.m_fontResDictHandle=0,this.m_imgResDictHandle=0,this.m_jsNamesHandle=0,this.m_pageHandles=[],this.m_pageStreamHandle=-1,this.m_streamLengthHandle=0,this.m_pageName="",this.m_parentPageName="",this.m_xrefTable=[],this.m_pageNumbers=[],this.m_hyperlinksInPage=[],this.m_hyperlinkMenusInPage=[],this.m_hyperlinkHandles=new Map,this.m_hyperlinkMenuHandles=new Map,this.m_bookmarksInPage=new Map,this.m_imageHandles=new Map,this.m_outlineRoot=Ct(),this.m_totalOutlineNodes=0,this.m_3dModelHandle=-1,this.m_3dExportMode=!1,this.m_strokeFontManager=null,this.m_outlineFontManager=null,this.m_out=[],this.m_outLength=0,this.m_work=null,this.m_workLength=0,this.m_encoder=new TextEncoder,this.m_renderSettings=t,this.m_debugPdfWriter=s.debugPdfWriter??!1,this.m_project=s.project??null}static GetDefaultFileExtension(){return"pdf"}GetPlotterType(){return Q.PDF}renderSettings(){if(!this.m_renderSettings)throw new Error("plotter has no render settings");return this.m_renderSettings}out(t){this.outBytes(this.m_encoder.encode(t))}outBytes(t){this.m_out.push(t),this.m_outLength+=t.length}work(t){this.workBytes(this.m_encoder.encode(t))}workBytes(t){if(!this.m_work)throw new Error("PDF drawing primitive called outside a page stream");this.m_work.push(t),this.m_workLength+=t.length}bytes(){const t=new Uint8Array(this.m_outLength);let e=0;for(const s of this.m_out)t.set(s,e),e+=s.length;return t}text(){let t="";for(const e of this.m_out)for(const s of e)t+=String.fromCharCode(s);return t}SetViewport(t,e,s,i){this.m_plotMirror=i,this.m_plotOffset=t,this.m_plotScale=s,this.m_IUsPerDecimil=e,this.m_iuPerDeviceUnit=1/e}Set3DExport(t){this.m_3dExportMode=t}encodeDoubleForPlotter(t){let e=pe(t);if((e.includes("e")||e.includes("E"))&&(e=I(t,10)),e.includes(".")){for(;e.length>1&&e.endsWith("0");)e=e.slice(0,-1);e.length>0&&e.endsWith(".")&&(e=e.slice(0,-1))}return e==="-0"&&(e="0"),e}SetCurrentLineWidth(t,e){let s=t;s!==K&&(s===Yt&&(s=this.renderSettings().GetDefaultPenWidth()),s===0&&(s=1),s!==this.m_currentPenWidth&&this.work(`${this.encodeDoubleForPlotter(this.userToDeviceSize(s))} w
`),this.m_currentPenWidth=s)}emitSetRGBColor(t,e,s,i){let n=t,r=e,o=s;i<1&&(n=n*i+(1-i),r=r*i+(1-i),o=o*i+(1-i));const h=this.encodeDoubleForPlotter(n),l=this.encodeDoubleForPlotter(r),a=this.encodeDoubleForPlotter(o);this.work(`${h} ${l} ${a} rg ${h} ${l} ${a} RG
`)}SetDash(t,e){let s=[];switch(e){case v.DASH:s=[Math.trunc(this.GetDashMarkLenIU(t)),Math.trunc(this.GetDashGapLenIU(t))];break;case v.DOT:s=[Math.trunc(this.GetDotMarkLenIU(t)),Math.trunc(this.GetDashGapLenIU(t))];break;case v.DASHDOT:s=[Math.trunc(this.GetDashMarkLenIU(t)),Math.trunc(this.GetDashGapLenIU(t)),Math.trunc(this.GetDotMarkLenIU(t)),Math.trunc(this.GetDashGapLenIU(t))];break;case v.DASHDOTDOT:s=[Math.trunc(this.GetDashMarkLenIU(t)),Math.trunc(this.GetDashGapLenIU(t)),Math.trunc(this.GetDotMarkLenIU(t)),Math.trunc(this.GetDashGapLenIU(t)),Math.trunc(this.GetDotMarkLenIU(t)),Math.trunc(this.GetDashGapLenIU(t))];break}const i=s.every(n=>n===0);if(s.length===0||i){this.work(`[] 0 d
`);return}this.work(`[${s.join(" ")}] 0 d
`)}Rect(t,e,s,i,n=0){if(s===b.NO_FILL&&i===0)return;if(this.SetCurrentLineWidth(i),n>0){const a=new Pe(t,{x:e.x-t.x,y:e.y-t.y});a.Normalize();const m=new Le(a);m.SetRadius(n),this.PlotPolyLineChain(m.Outline(),s,i,null);return}const r={x:e.x-t.x,y:e.y-t.y};if(r.x===0&&r.y===0){this.MoveTo({x:t.x,y:t.y}),this.FinishTo({x:t.x,y:t.y});return}if(Math.min(Math.abs(r.x),Math.abs(r.y))<i){const a=[{x:t.x,y:t.y},{x:e.x,y:t.y},{x:e.x,y:e.y},{x:t.x,y:e.y},{x:t.x,y:t.y}];this.PlotPoly(a,s,i);return}const o=this.userToDeviceCoordinates(t),h=this.userToDeviceCoordinates(e);let l;s===b.NO_FILL?l="S":l=i>0?"B":"f",this.work(`${this.encodeDoubleForPlotter(o.x)} ${this.encodeDoubleForPlotter(o.y)} ${this.encodeDoubleForPlotter(h.x-o.x)} ${this.encodeDoubleForPlotter(h.y-o.y)} re ${l}
`)}Circle(t,e,s,i){if(s===b.NO_FILL&&i===0)return;this.SetCurrentLineWidth(i);let n=s;const r=this.userToDeviceCoordinates(t);let o=this.userToDeviceSize(e/2);n===b.NO_FILL&&e<this.GetCurrentLineWidth()&&(n=b.FILLED_SHAPE,o=this.userToDeviceSize(e/2+i/2));const h=o*.551784,l=a=>this.encodeDoubleForPlotter(a);this.work(`${l(r.x-o)} ${l(r.y)} m ${l(r.x-o)} ${l(r.y+h)} ${l(r.x-h)} ${l(r.y+o)} ${l(r.x)} ${l(r.y+o)} c ${l(r.x+h)} ${l(r.y+o)} ${l(r.x+o)} ${l(r.y+h)} ${l(r.x+o)} ${l(r.y)} c ${l(r.x+o)} ${l(r.y-h)} ${l(r.x+h)} ${l(r.y-o)} ${l(r.x)} ${l(r.y-o)} c ${l(r.x-h)} ${l(r.y-o)} ${l(r.x-o)} ${l(r.y-h)} ${l(r.x-o)} ${l(r.y)} c ${n===b.NO_FILL?"s":"b"}
`)}PlotPolyLineChain(t,e,s,i){this.SetCurrentLineWidth(s);const n=new Set,r=[];for(let l=0;l<t.SegmentCount();++l)if(t.IsArcSegment(l)){const a=t.ArcIndex(l);if(!n.has(a)){n.add(a);const m=t.Arc(a),u=this.arcPath(m.GetCenter(),m.GetStartAngle(),m.GetCentralAngle(),m.GetRadius());for(let _=u.length-1;_>=0;--_)r.push(u[_])}}else{const a=t.Segment(l);r.push(this.userToDeviceCoordinates(a.A)),r.push(this.userToDeviceCoordinates(a.B))}if(r.length<=1)return;const o=l=>this.encodeDoubleForPlotter(l);let h=`${o(r[0].x)} ${o(r[0].y)} m `;for(let l=1;l<r.length;++l)h+=`${o(r[l].x)} ${o(r[l].y)} l `;e===b.NO_FILL?h+=`S
`:s===0?h+=`h f
`:h+=`b
`,this.work(h)}arcPath(t,e,s,i){const n=[];let r=e.negate(),o=r.sub(s);const h=new fe(5);r.gt(o)&&([r,o]=[o,r]),n.push(this.userToDeviceCoordinates({x:$(t.x+i*r.negate().Cos()),y:$(t.y+i*r.negate().Sin())}));for(let l=r.add(h);l.lt(o);l=l.add(h))n.push(this.userToDeviceCoordinates({x:$(t.x+i*l.negate().Cos()),y:$(t.y+i*l.negate().Sin())}));return n.push(this.userToDeviceCoordinates({x:$(t.x+i*o.negate().Cos()),y:$(t.y+i*o.negate().Sin())})),n}Arc(t,e,s,i,n,r){if(this.SetCurrentLineWidth(r),i<=0){this.Circle(J(t),this.GetCurrentLineWidth(),b.FILLED_SHAPE,0);return}const o=this.arcPath(t,e,s,i);if(o.length>=2){this.work(`${this.encodeDoubleForPlotter(o[0].x)} ${this.encodeDoubleForPlotter(o[0].y)} m `);for(let h=1;h<o.length;++h)this.work(`${this.encodeDoubleForPlotter(o[h].x)} ${this.encodeDoubleForPlotter(o[h].y)} l `)}if(n===b.NO_FILL)this.work(`S
`);else{const h=this.userToDeviceCoordinates(t);this.work(`${this.encodeDoubleForPlotter(h.x)} ${this.encodeDoubleForPlotter(h.y)} l b
`)}}PlotPoly(t,e,s=Yt,i){if(t.length<=1||e===b.NO_FILL&&s===0)return;this.SetCurrentLineWidth(s);const n=ce;let r=this.userToDeviceCoordinates(t[0]);this.work(`${I(r.x,n)} ${I(r.y,n)} m `);for(let o=1;o<t.length;o++)r=this.userToDeviceCoordinates(t[o]),this.work(`${I(r.x,n)} ${I(r.y,n)} l `);e===b.NO_FILL?this.work(`S
`):s===0?this.work(`h f
`):this.work(`b
`)}PenTo(t,e){if(e==="Z"){this.m_penState!=="Z"&&(this.work(`S
`),this.m_penState="Z",this.m_penLastpos={x:-1,y:-1});return}if(this.m_penState!==e||t.x!==this.m_penLastpos.x||t.y!==this.m_penLastpos.y){const s=this.userToDeviceCoordinates(t),i=ce;this.work(`${I(s.x,i)} ${I(s.y,i)} ${e==="D"?"l":"m"}
`)}this.m_penState=e,this.m_penLastpos={x:t.x,y:t.y}}PlotImage(t,e,s){const i={x:t.GetWidth(),y:t.GetHeight()},n={x:s*i.x,y:s*i.y},r=J({x:e.x-n.x/2,y:e.y+n.y/2}),o=this.userToDeviceCoordinates(r);let h=this.findHandleForImage(t);h===-1&&(h=this.allocPdfObject(),this.m_imageHandles.set(h,t)),this.work(`q ${this.encodeDoubleForPlotter(this.userToDeviceSize(n.x))} 0 0 ${this.encodeDoubleForPlotter(this.userToDeviceSize(n.y))} ${this.encodeDoubleForPlotter(o.x)} ${this.encodeDoubleForPlotter(o.y)} cm
`),this.work(`/Im${h} Do
`),this.work(`Q
`)}findHandleForImage(t){for(const[e,s]of this.m_imageHandles){if(s===t)return e;if(s.GetWidth()!==t.GetWidth()||s.GetHeight()!==t.GetHeight()||s.GetType()!==t.GetType()||s.HasAlpha()!==t.HasAlpha()||s.HasMask()!==t.HasMask()||s.GetMaskRed()!==t.GetMaskRed()||s.GetMaskGreen()!==t.GetMaskGreen()||s.GetMaskBlue()!==t.GetMaskBlue())continue;const i=s.GetWidth()*s.GetHeight();if(me(s.GetData(),t.GetData(),i*3)&&!(s.HasAlpha()&&!me(s.GetAlpha(),t.GetAlpha(),i)))return e}return-1}allocPdfObject(){return this.m_xrefTable.push(0),this.m_xrefTable.length-1}startPdfObject(t=-1){if(!this.m_outputFile)throw new Error("PDF object started before OpenFile");if(this.m_work)throw new Error("PDF object started inside a stream");let e=t;return e<0&&(e=this.allocPdfObject()),this.m_xrefTable[e]=this.m_outLength,this.out(`${e} 0 obj
`),e}closePdfObject(){if(this.m_work)throw new Error("PDF object closed inside a stream");this.out(`endobj
`)}startPdfStream(t=-1){const e=this.startPdfObject(t);return this.m_streamLengthHandle=this.allocPdfObject(),this.m_debugPdfWriter?this.out(`<< /Length ${this.m_streamLengthHandle} 0 R >>
stream
`):this.out(`<< /Length ${this.m_streamLengthHandle} 0 R /Filter /FlateDecode >>
stream
`),this.m_work=[],this.m_workLength=0,e}closePdfStream(){if(!this.m_work)throw new Error("PDF stream closed without being started");const t=this.m_workLength,e=new Uint8Array(t);let s=0;for(const n of this.m_work)e.set(n,s),s+=n.length;this.m_work=null,this.m_workLength=0;let i;if(this.m_debugPdfWriter)i=t,this.outBytes(e);else{const n=this.m_deflate(e);i=n.length,this.outBytes(n)}this.out(`
endstream
`),this.closePdfObject(),this.startPdfObject(this.m_streamLengthHandle),this.out(`${i}
`),this.closePdfObject()}StartPage(t,e="",s="",i=""){if(!this.m_outputFile)throw new Error("PDF page started before OpenFile");if(this.m_work)throw new Error("PDF page started inside a stream");this.m_pageNumbers.push(t),this.m_pageName=e===""?rt(ot("Page %s"),t):rt(ot("%s (Page %s)"),e,t),this.m_parentPageName=i===""?rt(ot("Page %s"),s):rt(ot("%s (Page %s)"),i,s);const n=J(this.PageSettings().GetSizeMils());this.m_paperSize={x:Math.trunc(n.x*(10/this.m_iuPerDeviceUnit)),y:Math.trunc(n.y*(10/this.m_iuPerDeviceUnit))},this.m_currentPenWidth=0,this.m_3dExportMode||(this.m_pageStreamHandle=this.startPdfStream(),this.work(`${this.encodeDoubleForPlotter(.0072*this.plotScaleAdjX)} 0 0 ${this.encodeDoubleForPlotter(.0072*this.plotScaleAdjY)} 0 0 cm 1 J 1 j 0 0 0 rg 0 0 0 RG ${this.encodeDoubleForPlotter(this.userToDeviceSize(this.renderSettings().GetDefaultPenWidth()))} w
`))}ClosePage(){this.m_pageStreamHandle!==-1&&this.closePdfStream();const t=.072,e={x:this.PageSettings().GetSizeMils().x*t,y:this.PageSettings().GetSizeMils().y*t},s=m=>{const u={x:m.x*t/(this.m_IUsPerDecimil*10),y:m.y*t/(this.m_IUsPerDecimil*10)},_={x:u.x,y:e.y-u.y};return this.m_plotMirror&&(this.m_mirrorIsHorizontal?_.x=e.x-u.x:_.y=u.y),_},i=[];for(const m of this.m_hyperlinksInPage){const u=s(m.box.pos),_=s(Ht(m.box));i.push(this.allocPdfObject()),this.m_hyperlinkHandles.set(i[i.length-1],{box:{pos:u,size:{x:_.x-u.x,y:_.y-u.y}},url:m.url})}for(const m of this.m_hyperlinkMenusInPage){const u=s(m.box.pos),_=s(Ht(m.box));i.push(this.allocPdfObject()),this.m_hyperlinkMenuHandles.set(i[i.length-1],{box:{pos:u,size:{x:_.x-u.x,y:_.y-u.y}},urls:m.urls})}let n=-1;this.m_3dExportMode&&(n=this.allocPdfObject(),i.push(n));let r=-1;i.length>0&&(r=this.startPdfObject(),this.out(`[${i.map(m=>`${m} 0 R`).join(" ")}]
`),this.closePdfObject());const o=this.startPdfObject();this.m_pageHandles.push(o),this.out(`<<
/Type /Page
/Parent ${this.m_pageTreeHandle} 0 R
/Resources <<
    /ProcSet [/PDF /Text /ImageC /ImageB]
    /Font ${this.m_fontResDictHandle} 0 R
    /XObject ${this.m_imgResDictHandle} 0 R >>
/MediaBox [0 0 ${this.encodeDoubleForPlotter(e.x)} ${this.encodeDoubleForPlotter(e.y)}]
`),this.m_pageStreamHandle!==-1&&this.out(`/Contents ${this.m_pageStreamHandle} 0 R
`),i.length>0&&this.out(`/Annots ${r} 0 R`),this.out(`>>
`),this.closePdfObject(),this.m_3dExportMode&&(this.startPdfObject(n),this.out(`<<
/Type /Annot
/Subtype /3D
/Rect [0 0 ${this.encodeDoubleForPlotter(e.x)} ${this.encodeDoubleForPlotter(e.y)}]
/NM (3D Annotation)
/3DD ${this.m_3dModelHandle} 0 R
/3DV 0
/3DA<</A/PO/D/PC/TB true/NP true>>
/3DI true
/P ${o} 0 R
>>
`),this.closePdfObject()),this.m_pageStreamHandle=-1;let h=this.emitGoToAction(o),l=this.m_outlineRoot;if(this.m_parentPageName!==""){const m=[this.m_outlineRoot];for(;m.length>0;){const u=m.pop();if(u.title===this.m_parentPageName){l=u;break}for(const _ of u.children)m.push(_)}}const a=this.addOutlineNode(l,h,this.m_pageName);for(const m of[...this.m_bookmarksInPage.keys()].sort(ue)){const u=this.m_bookmarksInPage.get(m),_=this.addOutlineNode(a,h,m);for(const E of u){const d=J(s(E.box.pos)),f=J(s(Ht(E.box)));h=this.emitGoToAction(o,d,f),this.addOutlineNode(_,h,E.ref)}_.children.sort((E,d)=>ue(E.title,d.title))}this.m_hyperlinksInPage=[],this.m_hyperlinkMenusInPage=[],this.m_bookmarksInPage=new Map}StartPlot(t,e=""){if(!this.m_outputFile)throw new Error("PDF plot started before OpenFile");return this.m_xrefTable=[0],this.m_hyperlinksInPage=[],this.m_hyperlinkMenusInPage=[],this.m_hyperlinkHandles=new Map,this.m_hyperlinkMenuHandles=new Map,this.m_bookmarksInPage=new Map,this.m_totalOutlineNodes=0,this.m_outlineRoot=Ct(),this.m_strokeFontManager?this.m_strokeFontManager.Reset():this.m_strokeFontManager=new Wt,this.m_outlineFontManager?this.m_outlineFontManager.Reset():this.m_outlineFontManager=new hs,this.out(`%PDF-1.5
`),this.outBytes(new Uint8Array([37,128,129,130,131,10])),this.m_pageTreeHandle=this.allocPdfObject(),this.m_fontResDictHandle=this.allocPdfObject(),this.m_imgResDictHandle=this.allocPdfObject(),this.m_jsNamesHandle=this.allocPdfObject(),this.StartPage(t,e),!0}emitGoToAction(t,e,s){const i=this.allocPdfObject();return this.startPdfObject(i),e&&s?this.out(`<</S /GoTo /D [${t} 0 R /FitR ${e.x} ${e.y} ${s.x} ${s.y}]
>>
`):this.out(`<</S /GoTo /D [${t} 0 R /Fit]
>>
`),this.closePdfObject(),i}addOutlineNode(t,e,s){const i=Ct(e,s,this.allocPdfObject());return t.children.push(i),this.m_totalOutlineNodes++,i}emitOutlineNode(t,e,s,i){const n=t.entryHandle;let r=-1,o=-1;for(let h=0;h<t.children.length;h++)h>=t.children.length-1?o=-1:o=t.children[h+1].entryHandle,this.emitOutlineNode(t.children[h],n,o,r),r=t.children[h].entryHandle;e!==-1&&(this.startPdfObject(n),this.out(`<<
/Title ${z(t.title)}
/Parent ${e} 0 R
`),s>0&&this.out(`/Next ${s} 0 R
`),i>0&&this.out(`/Prev ${i} 0 R
`),t.children.length>0&&(this.out(`/Count ${-1*t.children.length}
`),this.out(`/First ${t.children[0].entryHandle} 0 R
`),this.out(`/Last ${t.children[t.children.length-1].entryHandle} 0 R
`)),t.actionHandle!==-1&&this.out(`/A ${t.actionHandle} 0 R
`),this.out(`>>
`),this.closePdfObject())}emitOutline(){return this.m_outlineRoot.children.length>0?(this.m_outlineRoot.entryHandle=this.allocPdfObject(),this.emitOutlineNode(this.m_outlineRoot,-1,-1,-1),this.startPdfObject(this.m_outlineRoot.entryHandle),this.out(`<< /Type /Outlines
   /Count ${this.m_totalOutlineNodes}
   /First ${this.m_outlineRoot.children[0].entryHandle} 0 R
   /Last ${this.m_outlineRoot.children[this.m_outlineRoot.children.length-1].entryHandle} 0 R
>>
`),this.closePdfObject(),this.m_outlineRoot.entryHandle):-1}emitStrokeFonts(){if(this.m_strokeFontManager)for(const t of this.m_strokeFontManager.AllSubsets()){if(t.GlyphCount()<=1){t.SetCharProcsHandle(-1),t.SetFontHandle(-1),t.SetToUnicodeHandle(-1);continue}for(const u of t.Glyphs()){const _=this.startPdfStream();u.m_stream!==""&&this.work(`${u.m_stream}
`),this.closePdfStream(),u.m_charProcHandle=_}const e=this.startPdfObject();this.out(`<<
`);for(const u of t.Glyphs())this.out(`    /${u.m_name} ${u.m_charProcHandle} 0 R
`);this.out(`>>
`),this.closePdfObject(),t.SetCharProcsHandle(e);const s=this.startPdfStream(),i=t.BuildToUnicodeCMap();i!==""&&this.work(i),this.closePdfStream(),t.SetToUnicodeHandle(s);const n=1/t.UnitsPerEm(),r=t.FontBBoxMinX(),o=t.FontBBoxMinY(),h=t.FontBBoxMaxX(),l=t.FontBBoxMaxY(),a=u=>this.encodeDoubleForPlotter(u),m=this.startPdfObject();this.out(`<<
/Type /Font
/Subtype /Type3
/Name ${t.ResourceName()}
/FontBBox [ ${a(r)} ${a(o)} ${a(h)} ${a(l)} ]
`),this.out(`/FontMatrix [ ${a(n)} 0 0 ${a(n)} 0 0 ]
/CharProcs ${t.CharProcsHandle()} 0 R
`),this.out(`/Encoding << /Type /Encoding /Differences ${t.BuildDifferencesArray()} >>
`),this.out(`/FirstChar ${t.FirstChar()}
/LastChar ${t.LastChar()}
/Widths ${t.BuildWidthsArray()}
`),this.out(`/ToUnicode ${t.ToUnicodeHandle()} 0 R
/Resources << /ProcSet [/PDF /Text] >>
>>
`),this.closePdfObject(),t.SetFontHandle(m)}}emitOutlineFonts(){if(this.m_outlineFontManager)for(const t of this.m_outlineFontManager.AllSubsets()){if(!t.HasGlyphs())continue;const e=t.FontFileData();if(e.length===0)continue;const s=this.startPdfStream();t.SetFontFileHandle(s),this.workBytes(e),this.closePdfStream();const i=t.BuildCIDToGIDStream(),n=this.startPdfStream();t.SetCIDMapHandle(n),i.length>0&&this.workBytes(i),this.closePdfStream();const r=t.BuildToUnicodeCMap(),o=this.startPdfStream();t.SetToUnicodeHandle(o),r!==""&&this.work(r),this.closePdfStream();const h=u=>this.encodeDoubleForPlotter(u),l=this.startPdfObject();t.SetFontDescriptorHandle(l),this.out(`<<
/Type /FontDescriptor
/FontName /${t.BaseFontName()}
/Flags ${t.Flags()}
/ItalicAngle ${h(t.ItalicAngle())}
/Ascent ${h(t.Ascent())}
/Descent ${h(t.Descent())}
/CapHeight ${h(t.CapHeight())}
/StemV ${h(t.StemV())}
/FontBBox [ ${h(t.BBoxMinX())} ${h(t.BBoxMinY())} ${h(t.BBoxMaxX())} ${h(t.BBoxMaxY())} ]
/FontFile2 ${t.FontFileHandle()} 0 R
>>
`),this.closePdfObject();const a=this.startPdfObject();t.SetCIDFontHandle(a),this.out(`<<
/Type /Font
/Subtype /CIDFontType2
/BaseFont /${t.BaseFontName()}
/CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >>
/FontDescriptor ${t.FontDescriptorHandle()} 0 R
/W ${t.BuildWidthsArray()}
/CIDToGIDMap ${t.CIDMapHandle()} 0 R
>>
`),this.closePdfObject();const m=this.startPdfObject();t.SetFontHandle(m),this.out(`<<
/Type /Font
/Subtype /Type0
/BaseFont /${t.BaseFontName()}
/Encoding /Identity-H
/DescendantFonts [ ${t.CIDFontHandle()} 0 R ]
/ToUnicode ${t.ToUnicodeHandle()} 0 R
>>
`),this.closePdfObject()}}endPlotEmitResources(){if(this.emitOutlineFonts(),this.emitStrokeFonts(),this.startPdfObject(this.m_fontResDictHandle),this.out(`<<
`),this.m_outlineFontManager)for(const t of this.m_outlineFontManager.AllSubsets())t.FontHandle()>=0&&this.out(`    ${t.ResourceName()} ${t.FontHandle()} 0 R
`);if(this.m_strokeFontManager)for(const t of this.m_strokeFontManager.AllSubsets())t.FontHandle()>=0&&this.out(`    ${t.ResourceName()} ${t.FontHandle()} 0 R
`);this.out(`>>
`),this.closePdfObject(),this.startPdfObject(this.m_imgResDictHandle),this.out(`<<

`);for(const t of this.sortedImageHandles())this.out(`    /Im${t} ${t} 0 R
`);this.out(`>>
`),this.closePdfObject();for(const t of this.sortedImageHandles()){const e=this.m_imageHandles.get(t);this.startPdfObject(t);const s=this.allocPdfObject(),i=e.HasAlpha()||e.HasMask()?this.allocPdfObject():-1;this.out(`<<
/Type /XObject
/Subtype /Image
/BitsPerComponent 8
/ColorSpace ${this.m_colorMode?"/DeviceRGB":"/DeviceGray"}
/Width ${e.GetWidth()}
/Height ${e.GetHeight()}
/Filter /FlateDecode
/Length ${s} 0 R
`),i!==-1&&this.out(`/SMask ${i} 0 R
`),this.out(`>>
`),this.out(`stream
`);const n=this.m_outLength;this.outBytes(this.m_deflate(ps(e,us(this.renderSettings().GetBackgroundColor()),this.m_colorMode)));const r=this.m_outLength-n;if(this.out(`
endstream
`),this.closePdfObject(),this.startPdfObject(s),this.out(`${r}
`),this.closePdfObject(),i!==-1){this.startPdfObject(i);const o=this.allocPdfObject();this.out(`<<
/Type /XObject
/Subtype /Image
/BitsPerComponent 8
/ColorSpace /DeviceGray
/Width ${e.GetWidth()}
/Height ${e.GetHeight()}
/Length ${o} 0 R
/Filter /FlateDecode
>>
`),this.out(`stream
`);const h=this.m_outLength;this.outBytes(this.m_deflate(ys(e)));const l=this.m_outLength-h;this.out(`
endstream
`),this.closePdfObject(),this.startPdfObject(o),this.out(`${l}
`),this.closePdfObject()}}for(const t of[...this.m_hyperlinkHandles.keys()].sort((e,s)=>e-s)){const e=this.m_hyperlinkHandles.get(t);this.startPdfObject(t),this.emitAnnotRect(e.box);const s=_s(e.url);if(s!==null){let i=!1;for(let n=0;n<this.m_pageNumbers.length;++n)if(this.m_pageNumbers[n]===s){this.out(`/Dest [${this.m_pageHandles[n]} 0 R /FitB]
>>
`),i=!0;break}i||this.out(`/A << /Type /Action /S /NOP >>
>>
`)}else{let i=e.url;this.m_project&&(i=this.m_project.ResolveUriByEnvVars(i)),this.out(`/A << /Type /Action /S /URI /URI ${z(i)} >>
>>
`)}this.closePdfObject()}for(const t of[...this.m_hyperlinkMenuHandles.keys()].sort((e,s)=>e-s)){const e=this.m_hyperlinkMenuHandles.get(t),s=this.buildMenuJs(e.urls);this.startPdfObject(t),this.emitAnnotRect(e.box),this.out(`/A << /Type /Action /S /JavaScript /JS ${z(s)} >>
>>
`),this.closePdfObject()}this.startPdfObject(this.m_jsNamesHandle),this.out(`<< /JavaScript
 << /Names
    [ (JSInit) << /Type /Action /S /JavaScript /JS ${z(Es)} >> ]
 >>
>>
`),this.closePdfObject()}emitAnnotRect(t){const e=t.pos.x,s=t.pos.y,i=t.pos.x+t.size.x,n=t.pos.y+t.size.y;this.out(`<<
/Type /Annot
/Subtype /Link
/Rect [${this.encodeDoubleForPlotter(e)} ${this.encodeDoubleForPlotter(n)} ${this.encodeDoubleForPlotter(i)} ${this.encodeDoubleForPlotter(s)}]
/Border [16 16 0]
`)}sortedImageHandles(){return[...this.m_imageHandles.keys()].sort((t,e)=>t-e)}buildMenuJs(t){const e=i=>this.m_project?this.m_project.ResolveUriByEnvVars(i):i;let s=`ShM([
`;for(const i of t)if(i.startsWith("!")){const n=i.slice(i.indexOf("!")+1);if(n.indexOf("http:")>=0){const r=e(n.slice(n.indexOf("http:")));s+=`["${U(n)}", "${U(r)}"],
`}else if(n.indexOf("https:")>=0){const r=e(n.slice(n.indexOf("https:")));s+=`["${U(n)}", "${U(r)}"],
`}else if(n.indexOf("file:")>=0){let r=e(n.slice(n.indexOf("file:")));r=Mt(r);const o=n.slice(0,n.indexOf("file:"))+r;s+=`["${U(o)}", "${U(r)}"],
`}else{const r=n.indexOf(" = ");let o="",h=!1;r!==-1&&(o=e(n.slice(r+3)),(o.startsWith("/")||o.startsWith("${")||o.length>=2&&ae(o[0])&&o[1]===":"||o.startsWith("\\\\"))&&(o.startsWith("/")?o=`file://${o}`:(o=o.replaceAll("\\","/"),o.startsWith("//")?o=`file:${o}`:o=`file:///${o}`),o=Mt(o),h=!0)),h?s+=`["${U(n)}", "${U(o)}"],
`:s+=`["${U(n)}"],
`}}else if(i.startsWith("#")){const n=i.slice(i.indexOf("#")+1);for(let r=0;r<this.m_pageNumbers.length;++r)if(this.m_pageNumbers[r]===n){s+=`["${U(rt(ot("Show Page %s"),n))}", "#${r}"],
`;break}}else{let n=e(i);!n.startsWith("http:")&&!n.startsWith("https:")&&!n.startsWith("file:")&&(n.startsWith("/")||n.startsWith("${")?n=`file://${n}`:n.length>=2&&ae(n[0])&&n[1]===":"?(n=n.replaceAll("\\","/"),n=`file:///${n}`):n.startsWith("\\\\")&&(n=n.replaceAll("\\","/"),n=`file:${n}`)),n.startsWith("file:")&&(n=Mt(n)),(n.startsWith("http:")||n.startsWith("https:")||n.startsWith("file:"))&&(s+=`["${U(rt(ot("Open %s"),n))}", "${U(n)}"],
`)}return`${s}]);`}EndPlot(t=new Date){if(!this.m_outputFile)return!1;this.ClosePage(),this.m_3dExportMode||this.endPlotEmitResources(),this.startPdfObject(this.m_pageTreeHandle),this.out(`<<
/Type /Pages
/Kids [
`);for(const o of this.m_pageHandles)this.out(`${o} 0 R
`);this.out(`]
/Count ${this.m_pageHandles.length}
>>
`),this.closePdfObject();const e=this.startPdfObject(),s=fs(t);this.m_title===""&&(this.m_title=_e(this.m_filename,"\\"),this.m_title=_e(this.m_title,"/")),this.out(`<<
/Producer (KiCad PDF)
/CreationDate (${s})
/Creator ${z(this.m_creator)}
/Title ${z(this.m_title)}
/Author ${z(this.m_author)}
/Subject ${z(this.m_subject)}
`),this.out(`>>
`),this.closePdfObject();let i=-1;this.m_3dExportMode||(i=this.emitOutline());const n=this.startPdfObject();i>0?this.out(`<<
/Type /Catalog
/Pages ${this.m_pageTreeHandle} 0 R
/Version /1.5
/PageMode /UseOutlines
/Outlines ${i} 0 R
/Names ${this.m_jsNamesHandle} 0 R
/PageLayout /SinglePage
>>
`):this.out(`<<
/Type /Catalog
/Pages ${this.m_pageTreeHandle} 0 R
/Version /1.5
/PageMode /UseNone
/PageLayout /SinglePage
>>
`),this.closePdfObject();const r=this.m_outLength;this.out(`xref
0 ${this.m_xrefTable.length}
0000000000 65535 f 
`);for(let o=1;o<this.m_xrefTable.length;o++)this.out(`${ms(this.m_xrefTable[o],10)} 00000 n 
`);return this.out(`trailer
<< /Size ${this.m_xrefTable.length} /Root ${n} 0 R /Info ${e} 0 R >>
startxref
${r}
%%EOF
`),this.m_outputFile=!1,!0}Text(t,e,s,i,n,r,o,h,l,a,m,u,_,E){if(n.x===0||n.y===0)return;const d=s;let f=h;this.SetColor(e),this.SetCurrentLineWidth(f,E);const T={x:Math.abs(n.x),y:Math.abs(n.y)},x=n.x<0;f===0&&a&&(f=Ie(Math.min(T.x,T.y))),f<0&&(f=-f);const y=(u==null?void 0:u.font)??Oe.GetFont(),R=_ instanceof zt?_:(u==null?void 0:u.metrics)??zt.Default(),p=()=>{let N={x:t.x,y:t.y};if(y.IsStroke()){const S=new Fe;S.m_Size=T,S.m_StrokeWidth=f,S.m_Halign=r,S.m_Valign=o,S.m_Bold=a,S.m_Italic=l;let g=y.GetAlignedDrawPosition(d,{x:0,y:0},S,R);x&&(g={x:-g.x,y:g.y}),g=D(g,i),N={x:t.x+g.x,y:t.y+g.y}}else{const S={...y.StringBoundaryLimits(d,T,f,a,l,R)};x&&(S.x*=-1);const g=D({x:S.x,y:0},i),A=D({x:0,y:S.y},i);r===mt.GR_TEXT_H_ALIGN_CENTER?N={x:N.x-Math.trunc(g.x/2),y:N.y-Math.trunc(g.y/2)}:r===mt.GR_TEXT_H_ALIGN_RIGHT&&(N={x:N.x-g.x,y:N.y-g.y}),o===j.GR_TEXT_V_ALIGN_CENTER?N={x:N.x+Math.trunc(A.x/2),y:N.y+Math.trunc(A.y/2)}:o===j.GR_TEXT_V_ALIGN_TOP&&(N={x:N.x+A.x,y:N.y+A.y})}return N},V=new Ge(d).Parse();if(!V){let N=p();for(const S of Kt(d," "))N=this.renderWord(S,N,T,i,x,f,a,l,y,R,o,0);return}const G=p(),F=[];this.renderMarkupNode(V,G,T,i,x,f,a,l,y,R,o,0,F),this.drawOverbars(F,i,R)}renderWord(t,e,s,i,n,r,o,h,l,a,m,u){if(t==="")return e;let _=0;o&&(_|=k.BOLD),h&&(_|=k.ITALIC);const E=A=>l.GetTextAsGlyphs(null,null,A,s,{x:0,y:0},H,!1,{x:0,y:0},_).x,d=(A,L)=>({x:A.x+L.x,y:A.y+L.y});if(t===" "){const A={x:E(" "),y:0};return n&&(A.x*=-1),d(e,D(A,i))}if(t.includes("	")){const A=B=>{const et={x:E(B),y:0};return n&&(et.x*=-1),D(et,i)};let L="",M="";const W=()=>{M!==""&&(this.renderWord(M,d(e,A(L)),s,i,n,r,o,h,l,a,m,u),L+=M,M="")};for(const B of t)B==="	"?(W(),L+=B):M+=B;return W(),d(e,A(t))}const f=this.computeTextParameters(e,t,i,s,n,mt.GR_TEXT_H_ALIGN_LEFT,j.GR_TEXT_V_ALIGN_BOTTOM,r,h,o),{wideningFactor:T,ctm_a:x,ctm_b:y,ctm_c:R,ctm_d:p,heightFactor:V}=f;let{ctm_e:G,ctm_f:F}=f;const N={x:E(t),y:0};n&&(N.x*=-1);const S=d(e,D(N,i));if(u&k.SUPERSCRIPT){const A=l.IsOutline()?.05:.03,L=D({x:0,y:he(s.y*A)},i);G-=L.x,F+=L.y}else if(u&k.SUBSCRIPT){let A={x:0,y:0};l.IsStroke()&&(A.y=he(s.y*.01)),A=D(A,i),G+=A.x,F-=A.y}const g=A=>I(A,6);if(l.IsOutline()){const A=l,L=[];if(this.m_outlineFontManager&&this.m_outlineFontManager.EncodeString(t,A,h||(u&k.ITALIC)!==0,o||(u&k.BOLD)!==0,L),L.length>0){let W=1;m===j.GR_TEXT_V_ALIGN_CENTER?W=2:m===j.GR_TEXT_V_ALIGN_TOP&&(W=4);const et=this.userToDeviceSizeV(s).y*.17*W,Et=i.AsRadians(),Tt=Math.cos(Et),pt=Math.sin(Et),yt=G-et*pt,Pt=F+et*Tt,xt=R,bt=p;let X=!1,Bt=0,Lt=xt,It=bt,At=x,gt=y;const ge=h||(u&k.ITALIC)!==0,Re=o||(u&k.BOLD)!==0,$e=l.IsItalic(),Ne=l.IsBold(),De=A.IsFakeItalic();if(ge&&!($e&&!De)){let q=Ut;T<0&&(q=-q),Lt=xt+q*At,It=bt+q*gt,Bt=q,X=!0}Re&&!Ne&&(At*=1.03,gt*=1.03),X&&this.work(`% syn-italic tilt=${ut(Bt)} a=${ut(At)} b=${ut(gt)} c=${ut(Lt)} d=${ut(It)}
`),this.work(`q ${g(At)} ${g(gt)} ${g(Lt)} ${g(It)} ${g(yt)} ${g(Pt)} cm BT 0 Tr ${this.encodeDoubleForPlotter(T*100)} Tz `);for(const q of L){let Ot=`${q.m_subset.ResourceName()} ${this.encodeDoubleForPlotter(V)} Tf <`;for(const Xt of q.m_glyphs)Ot+=`${le(Xt.cid>>8&255)}${le(Xt.cid&255)}`;Ot+="> Tj ",this.work(Ot)}this.work(`ET
`),this.work(`Q
`)}}else{if(!this.m_strokeFontManager)return S;const A=[];if(this.m_strokeFontManager.EncodeString(t,A,r,s.x,s.y,o,h),A.length>0){const L=this.userToDeviceSizeV(s),M=L.y;let W=R,B=p;if(h){let X=-Ut;T<0&&(X=-X),W-=x*X,B-=y*X}const et=tt.GetCfg().m_PDFStrokeFontXOffset,Et=tt.GetCfg().m_PDFStrokeFontYOffset,Tt=et*L.x,pt=Et*L.y,yt=T<0?-1:1,Pt=G-pt*W-yt*Tt*x,xt=F-pt*B-yt*Tt*y,bt=T<0?-100:100;this.work(`q ${g(x)} ${g(y)} ${g(W)} ${g(B)} ${g(Pt)} ${g(xt)} cm BT 0 Tr ${this.encodeDoubleForPlotter(bt)} Tz `);for(const X of A)this.work(`${X.m_subset.ResourceName()} ${this.encodeDoubleForPlotter(M)} Tf ${ds(X.m_bytes)} Tj `);this.work(`ET
`),this.work(`Q
`)}}return S}renderMarkupNode(t,e,s,i,n,r,o,h,l,a,m,u,_){let E=e;if(!t)return E;let d=u,f=s,T=!1;if(!t.is_root()&&(t.isSubscript()?(d|=k.SUBSCRIPT,f={x:Math.trunc(s.x*.5),y:Math.trunc(s.y*.6)}):t.isSuperscript()&&(d|=k.SUPERSCRIPT,f={x:Math.trunc(s.x*.5),y:Math.trunc(s.y*.6)}),t.isOverbar()&&(T=!0),t.has_content())){const x=t.asWxString();for(const y of Kt(x," "))E=this.renderWord(y,E,f,i,n,r,o||(d&k.BOLD)!==0,h||(d&k.ITALIC)!==0,l,a,m,d)}for(const x of t.children){const y=E;E=this.renderMarkupNode(x,E,f,i,n,r,o,h,l,a,m,d,_),T&&_.push({startPos:y,endPos:E,fontSize:f,isOutline:l.IsOutline(),vAlign:m})}return E}drawOverbars(t,e,s){for(const i of t){const n={x:i.endPos.x-i.startPos.x,y:i.endPos.y-i.startPos.y};let r=Math.hypot(n.x,n.y);if(r<=1e-6){const E=e.AsRadians();n.x=Math.cos(E),n.y=Math.sin(E),r=1}n.x/=r,n.y/=r;const o={x:-n.y,y:n.x};let h=s.GetOverbarVerticalPosition(i.fontSize.y);i.isOutline?h+=i.fontSize.y*.16:h+=i.fontSize.y*.32;let l=1;switch(i.vAlign){case j.GR_TEXT_V_ALIGN_CENTER:l=i.isOutline?2:1;break;case j.GR_TEXT_V_ALIGN_TOP:l=i.isOutline?4:1;break;default:l=1;break}l>1&&(h+=(l-1)*(.17*i.fontSize.y));const a=i.fontSize.x*.1,m={x:i.startPos.x,y:i.startPos.y},u={x:i.endPos.x,y:i.endPos.y},_={x:-h*o.x,y:-h*o.y};m.x+=n.x*a+_.x,m.y+=n.y*a+_.y,u.x-=n.x*a-_.x,u.y-=n.y*a-_.y,this.MoveTo({x:$(m.x),y:$(m.y)}),this.LineTo({x:$(u.x),y:$(u.y)}),this.PenFinish()}}PlotText(t,e,s,i,n,r,o){const h={x:i.m_Size.x,y:i.m_Size.y};h.x===0||h.y===0||(i.m_Mirrored&&(h.x=-h.x),this.Text(t,e,s,i.m_Angle,h,i.m_Halign,i.m_Valign,i.m_StrokeWidth,i.m_Italic,i.m_Bold,i.m_Multiline,n,r,o))}encodeStringForPlotter(t){return z(t)}HyperlinkBox(t,e){this.m_hyperlinksInPage.push({box:$t(t),url:e})}HyperlinkMenu(t,e){this.m_hyperlinkMenusInPage.push({box:$t(t),urls:[...e]})}Bookmark(t,e,s=""){const i=this.m_bookmarksInPage.get(s);i?i.push({box:$t(t),ref:e}):this.m_bookmarksInPage.set(s,[{box:$t(t),ref:e}])}}function ps(c,t,e){const s=c.GetWidth(),i=c.GetHeight(),n=c.GetData(),r=c.HasMask(),o=[];for(let h=0;h<i;h++)for(let l=0;l<s;l++){const a=(h*s+l)*3;let m=n[a]&255,u=n[a+1]&255,_=n[a+2]&255;r&&m===c.GetMaskRed()&&u===c.GetMaskGreen()&&_===c.GetMaskBlue()&&(m=t.r,u=t.g,_=t.b),e?o.push(m,u,_):o.push($(m*.2126+u*.7152+_*.0722)&255)}return Uint8Array.from(o)}function ys(c){const t=c.GetWidth(),e=c.GetHeight();if(c.HasMask()){const s=c.GetData(),i=new Uint8Array(t*e);for(let n=0;n<e;n++)for(let r=0;r<t;r++){const o=(n*t+r)*3;i[n*t+r]=s[o]===c.GetMaskRed()&&s[o+1]===c.GetMaskGreen()&&s[o+2]===c.GetMaskBlue()?0:255}return i}return c.HasAlpha()?c.GetAlpha().slice(0,t*e):new Uint8Array(0)}function me(c,t,e){for(let s=0;s<e;s++)if(c[s]!==t[s])return!1;return!0}const Ht=c=>({x:c.pos.x+c.size.x,y:c.pos.y+c.size.y}),$t=c=>({pos:{x:c.pos.x,y:c.pos.y},size:{x:c.size.x,y:c.size.y}}),ue=(c,t)=>c<t?-1:c>t?1:0;function _e(c,t){const e=c.lastIndexOf(t);return e<0?c:c.slice(e+1)}const at=class at{constructor(){this.m_Type=1,this.m_Size={x:0,y:0},this.m_Corners=[],this.m_Radius=0,this.m_Rotation=H,this.m_DCode=0,this.m_ApertureAttribute=0,this.m_CustomAttribute=""}SetSize(t){this.m_Size=t}GetSize(){return this.m_Size}SetDiameter(t){this.m_Radius=Math.trunc(t/2)}GetDiameter(){return this.m_Type===1||this.m_Type===3?this.m_Size.x:this.m_Radius*2}SetRegPolyVerticeCount(t){let e=t;e<3?e=3:e>12&&(e=12),this.m_Type=3+e}GetRegPolyVerticeCount(){return this.m_Type-6+3}SetRotation(t){this.m_Rotation=t}GetRotation(){return this.m_Rotation}};at.AT_CIRCLE=1,at.AT_RECT=2,at.AT_PLOTTING=3,at.AT_OVAL=4;let St=at;const Z=(c,t)=>c.x===t.x&&c.y===t.y;function be(c,t){if(t.length!==c.length)return!1;const e=2;for(let s=0;s<c.length;s++)if(Math.abs(c[s].x-t[s].x)>e||Math.abs(c[s].y-t[s].y)>e)return!1;return!0}const Ae="FreePoly";class xs{constructor(t,e){this.m_Corners=[...t],this.m_Id=e}IsSamePoly(t){return be(this.m_Corners,t)}Format(t){let e="";e+=`%AM${Ae}${this.m_Id}*
`,e+=`4,1,${this.m_Corners.length},`;let s=0;const i=20;for(let n=0;n<=this.m_Corners.length;n++){let r=n;n>=this.m_Corners.length&&(r=0),e+=`${I(this.m_Corners[r].x*t,6)},${I((0-this.m_Corners[r].y)*t,6)},`,++s>=i&&(e+=`
`,s=0)}return e+=`$1*%
`,e}CornersCount(){return this.m_Corners.length}}class bs{constructor(){this.m_AMList=[]}ClearList(){this.m_AMList=[]}AmCount(){return this.m_AMList.length}Append(t){this.m_AMList.push(new xs(t,this.AmCount()))}FindAm(t){for(let e=0;e<this.AmCount();e++)if(this.m_AMList[e].IsSamePoly(t))return e;return-1}Format(t){let e="";for(let s=0;s<this.AmCount();s++)e+=this.m_AMList[s].Format(t);return e}}const As="RoundRect",gs=`%AMRoundRect*
0 Rectangle with rounded corners*
0 $1 Rounding radius*
0 $2 $3 $4 $5 $6 $7 $8 $9 X,Y pos of 4 corners*
0 Add a 4 corners polygon primitive as box body*
4,1,4,$2,$3,$4,$5,$6,$7,$8,$9,$2,$3,0*
0 Add four circle primitives for the rounded corners*
1,1,$1+$1,$2,$3*
1,1,$1+$1,$4,$5*
1,1,$1+$1,$6,$7*
1,1,$1+$1,$8,$9*
0 Add four rect primitives between the rounded corners*
20,1,$1+$1,$2,$3,$4,$5,0*
20,1,$1+$1,$4,$5,$6,$7,0*
20,1,$1+$1,$6,$7,$8,$9,0*
20,1,$1+$1,$8,$9,$2,$3,0*%
`,Rs="RotRect",$s=`%AMRotRect*
0 Rectangle, with rotation*
0 The origin of the aperture is its center*
0 $1 length*
0 $2 width*
0 $3 Rotation angle, in degrees counterclockwise*
0 Add horizontal line*
21,1,$1,$2,0,0,$3*%
`,Ns="HorizOval",Ds=`%AMHorizOval*
0 Thick line with rounded ends*
0 $1 width*
0 $2 $3 position (X,Y) of the first rounded end (center of the circle)*
0 $4 $5 position (X,Y) of the second rounded end (center of the circle)*
0 Add line between two ends*
20,1,$1,$2,$3,$4,$5,0*
0 Add two circle primitives to create the rounded ends*
1,1,$1,$2,$3*
1,1,$1,$4,$5*%
`,Ss="Outline4P",Ps=`%AMOutline4P*
0 Free polygon, 4 corners , with rotation*
0 The origin of the aperture is its center*
0 number of corners: always 4*
0 $1 to $8 corner X, Y*
0 $9 Rotation angle, in degrees counterclockwise*
0 create outline with 4 corners*
4,1,4,$1,$2,$3,$4,$5,$6,$7,$8,$1,$2,$9*%
`,Ls="Outline5P",Is=`%AMOutline5P*
0 Free polygon, 5 corners , with rotation*
0 The origin of the aperture is its center*
0 number of corners: always 5*
0 $1 to $10 corner X, Y*
0 $11 Rotation angle, in degrees counterclockwise*
0 create outline with 5 corners*
4,1,5,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$1,$2,$11*%
`,Os="Outline6P",Gs=`%AMOutline6P*
0 Free polygon, 6 corners , with rotation*
0 The origin of the aperture is its center*
0 number of corners: always 6*
0 $1 to $12 corner X, Y*
0 $13 Rotation angle, in degrees counterclockwise*
0 create outline with 6 corners*
4,1,6,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$1,$2,$13*%
`,Fs="Outline7P",Ms=`%AMOutline7P*
0 Free polygon, 7 corners , with rotation*
0 The origin of the aperture is its center*
0 number of corners: always 7*
0 $1 to $14 corner X, Y*
0 $15 Rotation angle, in degrees counterclockwise*
0 create outline with 7 corners*
4,1,7,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$1,$2,$15*%
`,Cs="Outline8P",Hs=`%AMOutline8P*
0 Free polygon, 8 corners , with rotation*
0 The origin of the aperture is its center*
0 number of corners: always 8*
0 $1 to $16 corner X, Y*
0 $17 Rotation angle, in degrees counterclockwise*
0 create outline with 8 corners*
4,1,8,$1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$1,$2,$17*%
`,ks=4990,ws=new TextEncoder,ct=c=>String(c).padStart(2,"0");function Us(c){return`${String(c.getFullYear()).padStart(4,"0")}-${ct(c.getMonth()+1)}-${ct(c.getDate())} ${ct(c.getHours())}:${ct(c.getMinutes())}:${ct(c.getSeconds())}`}const O=c=>c instanceof Nt?c:null;class Ys extends ye{constructor(){super(...arguments),this.m_objectAttributesDictionary="",this.m_apertureAttribute=0,this.m_work=[],this.m_final="",this.m_date=null,this.m_apertures=[],this.m_currentApertureIdx=-1,this.m_hasApertureRoundRect=!1,this.m_hasApertureRotOval=!1,this.m_hasApertureRotRect=!1,this.m_hasApertureOutline4P=!1,this.m_hasApertureChamferedRect=!1,this.m_gerberUnitInch=!1,this.m_gerberUnitFmt=6,this.m_gerberDisableApertMacros=!1,this.m_useX2format=!0,this.m_useNetAttributes=!0,this.m_am_freepoly_list=new bs}GetPlotterType(){return Q.GERBER}static GetDefaultFileExtension(){return"gbr"}SetDate(t){this.m_date=t}text(){return this.m_final}bytes(){return ws.encode(this.m_final)}print(t){this.m_work.push(t)}println(t){this.m_work.push(`${t}
`)}SetDash(t,e){}SetColor(t){}SetViewport(t,e,s,i){this.m_plotMirror=!1,this.m_plotOffset=t,this.m_plotScale=1,this.m_IUsPerDecimil=e,this.m_iuPerDeviceUnit=10**this.m_gerberUnitFmt/(this.m_IUsPerDecimil*1e4),this.m_paperSize={x:0,y:0}}SetGerberCoordinatesFormat(t,e=!1){this.m_gerberUnitInch=e,this.m_gerberUnitFmt=t,this.m_iuPerDeviceUnit=10**this.m_gerberUnitFmt/(this.m_IUsPerDecimil*1e4),this.m_gerberUnitInch||(this.m_iuPerDeviceUnit*=25.4)}UseX2format(t){this.m_useX2format=t}UseX2NetAttributes(t){this.m_useNetAttributes=t}DisableApertMacros(t){this.m_gerberDisableApertMacros=t}emitDcode(t,e){this.println(`X${$(t.x)}Y${$(t.y)}D${ct(e)}*`)}ClearAllAttributes(){this.m_useX2format?this.println("%TD*%"):this.println("G04 #@! TD*"),this.m_objectAttributesDictionary=""}clearNetAttribute(){this.m_objectAttributesDictionary!==""&&(this.m_useX2format?this.println("%TD*%"):this.println("G04 #@! TD*"),this.m_objectAttributesDictionary="")}StartBlock(t){this.EndBlock(t)}EndBlock(t){this.clearNetAttribute()}formatNetAttribute(t){if(t===null||!this.m_useNetAttributes)return;const e=!this.m_useX2format,s={value:!1},i={value:""},n={value:this.m_objectAttributesDictionary},r=Ce(i,n,t,s,e);this.m_objectAttributesDictionary=n.value,r&&(s.value&&this.clearNetAttribute(),i.value!==""&&this.print(i.value),this.m_useX2format&&t.m_ExtraData!==""&&this.print(t.m_ExtraData))}StartPlot(t){var n,r;if(this.m_hasApertureRoundRect=!1,this.m_hasApertureRotOval=!1,this.m_hasApertureRotRect=!1,this.m_hasApertureOutline4P=!1,this.m_hasApertureChamferedRect=!1,this.m_am_freepoly_list.ClearList(),!this.m_outputFile)return!1;this.m_work=[],this.m_final="";for(const o of this.m_headerExtraLines)o!==""&&this.println(o);const e=this.m_gerberUnitInch?3:4;this.println(`%FSLAX${e}${this.m_gerberUnitFmt}Y${e}${this.m_gerberUnitFmt}*%`),this.println(`G04 Gerber Fmt ${e}.${this.m_gerberUnitFmt}, Leading zero omitted, Abs format (unit ${this.m_gerberUnitInch?"inch":"mm"})*`);const s=`${this.m_creator} ${Xe()}`,i=this.m_date??new Date;if(this.println(`G04 Created by ${je} (${s}) date ${Us(i)}*`),this.m_gerberUnitInch?this.println("%MOIN*%"):this.println("%MOMM*%"),this.println("%LPD*%"),this.println("G01*"),this.println("G04 APERTURE LIST*"),this.m_renderSettings){const o=Math.trunc(.1*this.m_IUsPerDecimil*1e4/25.4);(r=(n=this.m_renderSettings).SetDefaultPenWidth)==null||r.call(n,Math.max(this.m_renderSettings.GetDefaultPenWidth(),o))}return!0}EndPlot(){var s;this.println("M02*");const t=this.m_work.join("");this.m_work=[];let e="";for(const i of t.match(/[^\n]*\n|[^\n]+$/g)??[])if(e+=i,((s=/[^\r\n]+/.exec(i))==null?void 0:s[0])==="G04 APERTURE LIST*"){if(this.m_hasApertureRoundRect||this.m_hasApertureRotOval||this.m_hasApertureOutline4P||this.m_hasApertureRotRect||this.m_hasApertureChamferedRect||this.m_am_freepoly_list.AmCount()){if(e+=`G04 Aperture macros list*
`,this.m_hasApertureRoundRect&&(e+=gs),this.m_hasApertureRotOval&&(e+=Ds),this.m_hasApertureRotRect&&(e+=$s),this.m_hasApertureOutline4P&&(e+=Ps),this.m_hasApertureChamferedRect&&(e+=Is,e+=Gs,e+=Ms,e+=Hs),this.m_am_freepoly_list.AmCount()){let r=1e-4*this.m_plotScale/this.m_IUsPerDecimil;this.m_gerberUnitInch||(r*=25.4),e+=this.m_am_freepoly_list.Format(r)}e+=`G04 Aperture macros list end*
`}e+=this.writeApertureList(),e+=`G04 APERTURE END LIST*
`}return this.m_final=e,this.m_outputFile=!1,!0}SetCurrentLineWidth(t,e){let s=t;if(s===K)return;s===Yt&&(s=this.renderSettings().GetDefaultPenWidth());const i=O(e);let n=0,r="";i&&(n=i.GetApertureAttrib(),r=i.GetCustomAttribute()),this.selectAperture({x:s,y:s},0,H,3,n,r),this.m_currentPenWidth=s}GetOrCreateAperture(t,e,s,i,n,r){let o=9;for(let l=0;l<this.m_apertures.length;++l){const a=this.m_apertures[l];if(o=a.m_DCode,a.m_Type===i&&Z(a.m_Size,t)&&a.m_Radius===e&&a.m_Rotation.equals(s)&&a.m_ApertureAttribute===n&&a.m_CustomAttribute===r)return l}const h=new St;return h.m_Size={x:t.x,y:t.y},h.m_Type=i,h.m_Radius=e,h.m_Rotation=s,h.m_DCode=o+1,h.m_ApertureAttribute=n,h.m_CustomAttribute=r,this.m_apertures.push(h),this.m_apertures.length-1}GetOrCreateApertureCorners(t,e,s,i,n){let r=9;s===24&&this.m_am_freepoly_list.FindAm(t)<0&&this.m_am_freepoly_list.Append(t);for(let h=0;h<this.m_apertures.length;++h){const l=this.m_apertures[h];if(r=l.m_DCode,l.m_Type===s&&l.m_Corners.length===t.length&&l.m_Rotation.equals(e)&&l.m_ApertureAttribute===i&&l.m_CustomAttribute===n&&be(l.m_Corners,t))return h}const o=new St;return o.m_Corners=t.map(h=>({x:h.x,y:h.y})),o.m_Size={x:0,y:0},o.m_Type=s,o.m_Radius=0,o.m_Rotation=e,o.m_DCode=r+1,o.m_ApertureAttribute=i,o.m_CustomAttribute=n,this.m_apertures.push(o),this.m_apertures.length-1}selectAperture(t,e,s,i,n,r){const o=this.m_apertures[this.m_currentApertureIdx];let h=this.m_currentApertureIdx<0||o.m_Type!==i||!Z(o.m_Size,t)||o.m_Radius!==e||!o.m_Rotation.equals(s);h||(h=o.m_ApertureAttribute!==n||o.m_CustomAttribute!==r),h&&(this.m_currentApertureIdx=this.GetOrCreateAperture(t,e,s,i,n,r),this.println(`D${this.m_apertures[this.m_currentApertureIdx].m_DCode}*`))}selectApertureCorners(t,e,s,i,n){const r=this.m_apertures[this.m_currentApertureIdx];let o=this.m_currentApertureIdx<0||r.m_Type!==s||r.m_Corners.length!==t.length||!r.m_Rotation.equals(e);if(!o){for(let h=0;h<t.length;h++)if(!Z(t[h],r.m_Corners[h])){o=!0;break}}o||(o=r.m_ApertureAttribute!==i||r.m_CustomAttribute!==n),o&&(this.m_currentApertureIdx=this.GetOrCreateApertureCorners(t,e,s,i,n),this.println(`D${this.m_apertures[this.m_currentApertureIdx].m_DCode}*`))}selectApertureWithAttributes(t,e,s,i,n,r){const o=this.userToDeviceCoordinates(t);let h=0,l="";e&&(h=e.GetApertureAttrib(),l=e.GetCustomAttribute()),this.selectAperture(s,i,n,r,h,l),e&&this.formatNetAttribute(e.m_NetlistMetadata),this.emitDcode(o,3)}writeApertureList(){let t="",e=!1;this.m_useX2format||(e=!0);for(const s of this.m_apertures){let i=1e-4*this.m_plotScale/this.m_IUsPerDecimil;this.m_gerberUnitInch||(i*=25.4);const n=s.m_ApertureAttribute;n!==this.m_apertureAttribute&&(t+=He.FormatAttribute(n,e,s.m_CustomAttribute)),t+=`%ADD${s.m_DCode}`;const r=o=>I(o,6);switch(s.m_Type){case 1:t+=`C,${r(s.GetDiameter()*i)}*%
`;break;case 2:t+=`R,${r(s.m_Size.x*i)}X${r(s.m_Size.y*i)}*%
`;break;case 3:t+=`C,${r(s.m_Size.x*i)}*%
`;break;case 4:t+=`O,${r(s.m_Size.x*i)}X${r(s.m_Size.y*i)}*%
`;break;case 5:case 6:case 7:case 8:case 9:case 10:case 11:case 12:case 13:case 14:case 15:t+=`P,${r(s.GetDiameter()*i)}X${s.GetRegPolyVerticeCount()}X${r(s.GetRotation().AsDegrees())}*%
`;break;case 16:{const o={x:Math.trunc(s.m_Size.x/2)-s.m_Radius,y:Math.trunc(s.m_Size.y/2)-s.m_Radius},h=10;o.x=Math.max(o.x,h),o.y=Math.max(o.y,h);const l=[{x:-o.x,y:-o.y},{x:o.x,y:-o.y},{x:o.x,y:o.y},{x:-o.x,y:o.y}].map(a=>D(a,s.m_Rotation.negate()));t+=`${As},${r(s.m_Radius*i)}X`;for(let a=0;a<4;a++)t+=`${r(l[a].x*i)}X${r(l[a].y*i)}X`;t+=`0*%
`;break}case 17:t+=`${Rs},${r(s.m_Size.x*i)}X${r(s.m_Size.y*i)}X${r(s.m_Rotation.AsDegrees())}*%
`;break;case 18:case 19:case 20:case 21:case 22:switch(s.m_Type){case 18:t+=Ss;break;case 19:t+=Ls;break;case 20:t+=Os;break;case 21:t+=Fs;break;case 22:t+=Cs;break}t+=",";for(const o of s.m_Corners)t+=`${r(o.x*i)}X${r((0-o.y)*i)}X`;t+=`${r(s.m_Rotation.AsDegrees())}*%
`;break;case 23:{const o=s.m_Size.x-s.m_Size.y,h=D({x:Math.trunc(o/2),y:0},s.m_Rotation),l=D({x:-Math.trunc(o/2),y:0},s.m_Rotation);t+=`${Ns},${r(s.m_Size.y*i)}X${r(h.x*i)}X${r((0-h.y)*i)}X${r(l.x*i)}X${r((0-l.y)*i)}X0*%
`;break}case 24:{const o=this.m_am_freepoly_list.FindAm(s.m_Corners);t+=`${Ae}${o},${r(s.m_Rotation.AsDegrees())}*%
`;break}}this.m_apertureAttribute=n,n&&(this.m_useX2format?t+=`%TD*%
`:t+=`G04 #@! TD*
`,this.m_apertureAttribute=0)}return t}PenTo(t,e){const s=this.userToDeviceCoordinates(t);switch(e){case"Z":break;case"U":this.emitDcode(s,2);break;case"D":this.emitDcode(s,1)}this.m_penState=e}Rect(t,e,s,i,n=0){const r=[];r.push(t),r.push({x:t.x,y:e.y}),r.push(e),r.push({x:e.x,y:t.y}),r.push(t),this.PlotPoly(r,s,i,null)}Circle(t,e,s,i){const n=Math.trunc(e/2);this.Arc(t,H,it,n,s,i),this.Arc(t,it,it,n,s,i)}Arc(t,e,s,i,n,r){if(this.SetCurrentLineWidth(r),Math.abs(i*s.AsRadians())<100||Math.abs(s.AsDegrees())<.1)this.polyArc(t,e,s,i,n,this.GetCurrentLineWidth());else{const h=e.add(s);this.plotArc(J(t),e,h,i,!1)}}plotArcShape(t,e){const s=t.GetP0(),i=t.GetP1(),n=t.GetCenter();e?this.LineTo(s):this.MoveTo(s);const r=this.userToDeviceCoordinates(i),o=this.userToDeviceCoordinates(n),h=this.userToDeviceCoordinates(s),l={x:o.x-h.x,y:o.y-h.y},a=new ke(J(h),J(this.userToDeviceCoordinates(t.GetArcMid())),J(r),0);this.println("G75*"),a.IsClockwise()?this.println("G02*"):this.println("G03*"),this.println(`X${$(r.x)}Y${$(r.y)}I${$(l.x)}J${$(l.y)}D01*`),this.println("G01*")}plotArc(t,e,s,i,n){const r={x:$(t.x+i*e.Cos()),y:$(t.y+i*e.Sin())};n?this.LineTo(r):this.MoveTo(r);const o={x:$(t.x+i*s.Cos()),y:$(t.y+i*s.Sin())},h=this.userToDeviceCoordinates(o),l=this.userToDeviceCoordinates(t),a=this.userToDeviceCoordinates(r),m={x:l.x-a.x,y:l.y-a.y};this.println("G75*"),e.gt(s)?this.println("G03*"):this.println("G02*"),this.println(`X${$(h.x)}Y${$(h.y)}I${$(m.x)}J${$(m.y)}D01*`),this.println("G01*")}PlotGerberRegionLineChain(t,e){if(t.PointCount()<=2)return;let s=!1;if(e){const i=e.m_ApertureMetadata.FormatAttribute(!this.m_useX2format);i!==""&&(this.print(i),s=!0)}this.PlotPolyLineChain(t,b.FILLED_SHAPE,0,e),s&&(this.m_useX2format?this.println("%TD.AperFunction*%"):this.println("G04 #@! TD.AperFunction*"))}PlotGerberRegion(t,e){if(t.length<=2)return;let s=!1;if(e){const i=e.m_ApertureMetadata.FormatAttribute(!this.m_useX2format);i!==""&&(this.print(i),s=!0)}this.PlotPoly(t,b.FILLED_SHAPE,0,e),s&&(this.m_useX2format?this.println("%TD.AperFunction*%"):this.println("G04 #@! TD.AperFunction*"))}PlotPolyAsRegion(t,e,s,i){(s||e===b.NO_FILL)&&this.PlotPolyLineChain(t,b.NO_FILL,s,i),e!==b.NO_FILL&&this.PlotGerberRegionLineChain(t,i)}PlotPolyLineChain(t,e,s,i){if(t.CPoints().length<=1)return;const n=O(i);n&&this.formatNetAttribute(n.m_NetlistMetadata);const r=t.CPoint(0),o=t.CLastPoint();if(e!==b.NO_FILL){this.println("G36*"),this.MoveTo(r),this.println("G01*");for(let h=1;h<t.PointCount();h++){const l=t.ArcIndex(h);if(l<0)this.LineTo(t.CPoint(h));else{const a=t.Arc(l);for(this.plotArcShape(a,!0);h+1<t.PointCount()&&l===t.ArcIndex(h+1);)h++}}Z(r,o)||this.FinishTo(r),this.println("G37*")}else if(s!==0){this.SetCurrentLineWidth(s,n),this.MoveTo(r);for(let h=1;h<t.PointCount();h++){const l=t.ArcIndex(h);if(l<0)this.LineTo(t.CPoint(h));else{const a=t.Arc(l);for(this.plotArcShape(a,!0);h+1<t.PointCount()&&l===t.ArcIndex(h+1);)h++}}!Z(r,o)&&(t.IsClosed()||e!==b.NO_FILL)&&this.LineTo(r),this.PenFinish()}}PlotPoly(t,e,s,i){if(t.length<=1)return;const n=O(i);n&&this.formatNetAttribute(n.m_NetlistMetadata);const r=t[0],o=t[t.length-1];if(e!==b.NO_FILL){this.println("G36*"),this.MoveTo(r),this.println("G01*");for(let h=1;h<t.length;h++)this.LineTo(t[h]);Z(r,o)||this.FinishTo(r),this.println("G37*")}if(s!==0||e===b.NO_FILL){this.SetCurrentLineWidth(s,n),this.MoveTo(r);for(let h=1;h<t.length;h++)this.LineTo(t[h]);e!==b.NO_FILL&&!Z(o,r)&&this.LineTo(r),this.PenFinish()}}ThickSegment(t,e,s,i){const n=O(i);if(n&&this.formatNetAttribute(n.m_NetlistMetadata),this.SetCurrentLineWidth(s,i),Z(t,e)){this.MoveTo(t),this.FinishTo(e);return}super.ThickSegment(t,e,K,i)}ThickArc(t,e,s,i,n,r){const o=O(r);o&&this.formatNetAttribute(o.m_NetlistMetadata),this.SetCurrentLineWidth(n,r),super.ThickArc(t,e,s,i,K,r)}ThickRect(t,e,s,i){const n=O(i);n&&this.formatNetAttribute(n.m_NetlistMetadata),this.SetCurrentLineWidth(s,i),super.ThickRect(t,e,K,i)}ThickCircle(t,e,s,i){const n=O(i);n&&this.formatNetAttribute(n.m_NetlistMetadata),this.SetCurrentLineWidth(s,i),super.ThickCircle(t,e,K,i)}FilledCircle(t,e,s){const i=O(s);i&&this.formatNetAttribute(i.m_NetlistMetadata),this.SetCurrentLineWidth(Math.trunc(e/2),s),this.Circle(t,Math.trunc(e/2),b.NO_FILL,K)}ThickPoly(t,e,s){const i=O(s);i&&this.formatNetAttribute(i.m_NetlistMetadata),this.SetCurrentLineWidth(e,s),super.ThickPoly(t,K,s)}FlashPadCircle(t,e,s){const i={x:e,y:e},n=O(s);this.selectApertureWithAttributes(t,n,i,0,H,1)}FlashPadOval(t,e,s,i){const n={x:e.x,y:e.y};let r=s.Clone();r.Normalize();const o=O(i);if(r.IsCardinal())r.IsCardinal90()&&([n.x,n.y]=[n.y,n.x]),this.selectApertureWithAttributes(t,o,n,0,H,4);else{if(!this.m_gerberDisableApertMacros){this.m_hasApertureRotOval=!0,n.x<n.y&&([n.x,n.y]=[n.y,n.x],r=r.add(lt),r.gt(it)&&(r=r.sub(it))),this.selectApertureWithAttributes(t,o,n,0,r,23);return}this.FlashPadRoundRect(t,e,Math.trunc(Math.min(e.x,e.y)/2),r,i)}}FlashPadRect(t,e,s,i){const n={x:e.x,y:e.y},r=O(i);if(s.IsCardinal())s.IsCardinal90()&&([n.x,n.y]=[n.y,n.x]),this.selectApertureWithAttributes(t,r,n,0,H,2);else if(!this.m_gerberDisableApertMacros)this.m_hasApertureRotRect=!0,this.selectApertureWithAttributes(t,r,n,0,s,17);else{const o=Math.trunc(n.x/2),h=Math.trunc(n.y/2),l=[{x:-o,y:h},{x:-o,y:-h},{x:o,y:-h},{x:o,y:h}];this.FlashPadTrapez(t,l,s,i)}}FlashPadRoundRect(t,e,s,i,n){const r=O(n);if(!this.m_gerberDisableApertMacros){this.m_hasApertureRoundRect=!0,this.selectApertureWithAttributes(t,r,e,s,i,16);return}let o=!1;if(r){this.formatNetAttribute(r.m_NetlistMetadata);const h=r.m_ApertureMetadata.FormatAttribute(!this.m_useX2format);h!==""&&(this.print(h),o=!0)}this.plotRoundRectAsRegion(t,e,s,i),o&&(this.m_useX2format?this.println("%TD.AperFunction*%"):this.println("G04 #@! TD.AperFunction*"))}plotRoundRectAsRegion(t,e,s,i){const n=Math.trunc(e.x/2),r=Math.trunc(e.y/2),o=[];o.push({m_start:{x:-n,y:r-s},m_end:{x:-n,y:-r+s},m_center:{x:-n+s,y:-r+s},m_arc_angle_start:i.add(it)}),o.push({m_start:{x:-n+s,y:-r},m_end:{x:n-s,y:-r},m_center:{x:n-s,y:-r+s},m_arc_angle_start:i.add(lt)}),o.push({m_start:{x:n,y:-r+s},m_end:{x:n,y:r-s},m_center:{x:n-s,y:r-s},m_arc_angle_start:i.add(H)});const h={m_start:{x:n-s,y:r},m_end:{x:-n+s,y:r},m_center:{x:-n+s,y:r-s},m_arc_angle_start:i.sub(lt)};o.push(h);let l={x:0,y:0};const a=h.m_arc_angle_start.sub(lt);for(const _ of o){const E=D(_.m_start,i),d=D(_.m_end,i),f=D(_.m_center,i);_.m_start={x:E.x+t.x,y:E.y+t.y},_.m_end={x:d.x+t.x,y:d.y+t.y},_.m_center={x:f.x+t.x,y:f.y+t.y},l=_.m_center}const m={x:l.x+$(s*a.Cos()),y:l.y-$(s*a.Sin())};this.println("G36*"),this.println("G01*");const u=m;this.MoveTo(u);for(const _ of o)s?this.plotArc(_.m_center,_.m_arc_angle_start.negate(),_.m_arc_angle_start.negate().add(lt),s,!0):this.LineTo(_.m_end);this.println("G37*")}FlashPadCustom(t,e,s,i,n){const r=O(n),o=r?r.Clone():new Nt,h=i.CloneDropTriangulation();for(let l=0;l<h.OutlineCount();++l){const a=h.Outline(l),m=[];for(let u=0;u<a.PointCount();++u){const _=a.CPoint(u);m.push({x:_.x,y:_.y})}if(m.push(m[0]),this.m_gerberDisableApertMacros||m.length>ks)this.PlotGerberRegion(m,o);else{for(let _=0;_<m.length;_++){const E={x:m[_].x-t.x,y:m[_].y-t.y};m[_]=D(E,s.negate())}const u=this.userToDeviceCoordinates(t);this.selectApertureCorners(m,s,24,o.GetApertureAttrib(),o.GetCustomAttribute()),this.formatNetAttribute(o.m_NetlistMetadata),this.emitDcode(u,3)}}}FlashPadChamferRoundRect(t,e,s,i,n,r,o){const h=O(o),l=h?h.Clone():new Nt,a=this.userToDeviceCoordinates(t),m=new Ee,u=[];if(s!==0&&n!==15||this.m_gerberDisableApertMacros){kt(m,t,e,r,s,i,n,0,this.GetPlotterArcHighDef(),wt.ERROR_INSIDE);const T=m.Outline(0);for(let x=0;x<T.PointCount();x++){const y=T.CPoint(x);u.push({x:y.x,y:y.y})}if(u.push(u[0]),this.m_gerberDisableApertMacros)this.PlotGerberRegion(u,l);else{for(let x=0;x<u.length;x++){const y={x:u[x].x-t.x,y:u[x].y-t.y};u[x]=D(y,r.negate())}this.selectApertureCorners(u,r,24,l.GetApertureAttrib(),l.GetCustomAttribute()),this.formatNetAttribute(l.m_NetlistMetadata),this.emitDcode(a,3)}return}kt(m,{x:0,y:0},e,H,0,i,n,0,this.GetPlotterArcHighDef(),wt.ERROR_INSIDE);const E=m.Outline(0);for(let T=0;T<E.PointCount();T++){const x=E.CPoint(T);u.push({x:x.x,y:x.y})}const f={4:18,5:19,6:20,7:21,8:22}[u.length];f===void 0||(u.length===4?this.m_hasApertureOutline4P=!0:this.m_hasApertureChamferedRect=!0,this.selectApertureCorners(u,r,f,l.GetApertureAttrib(),l.GetCustomAttribute())),this.formatNetAttribute(l.m_NetlistMetadata),this.emitDcode(a,3)}FlashPadTrapez(t,e,s,i){const n=[e[0],e[1],e[2],e[3]].map(h=>{const l=D(h,s);return{x:l.x+t.x,y:l.y+t.y}});n.push(n[0]);const r=O(i),o=r?r.Clone():new Nt;if(!this.m_gerberDisableApertMacros){this.m_hasApertureOutline4P=!0;const h=this.userToDeviceCoordinates(t),l=[e[0],e[1],e[2],e[3]];let a=0,m="";r&&(a=r.GetApertureAttrib(),m=r.GetCustomAttribute()),this.selectApertureCorners(l,s,18,a,m),r&&this.formatNetAttribute(r.m_NetlistMetadata),this.emitDcode(h,3);return}this.PlotGerberRegion(n,o)}FlashRegularPolygon(t,e,s,i,n){const r=O(n),o=6+s-3;this.selectApertureWithAttributes(t,r,{x:0,y:0},Math.trunc(e/2),i,o)}Text(t,e,s,i,n,r,o,h,l,a,m,u,_,E){const d=O(E);d&&this.formatNetAttribute(d.m_NetlistMetadata),super.Text(t,e,s,i,n,r,o,h,l,a,m,u,_,E)}PlotText(t,e,s,i,n,r,o){const h=O(o);h&&this.formatNetAttribute(h.m_NetlistMetadata),super.PlotText(t,e,s,i,n,r,o)}SetLayerPolarity(t){t?this.println("%LPD*%"):this.println("%LPC*%")}}function Ks(c){switch(c){case Q.DXF:return es.GetDefaultFileExtension();case Q.POST:return Ke.GetDefaultFileExtension();case Q.PDF:return Ts.GetDefaultFileExtension();case Q.GERBER:return Ys.GetDefaultFileExtension();case Q.SVG:return ze.GetDefaultFileExtension();default:return""}}const de=(c,t)=>c.r===t.r&&c.g===t.g&&c.b===t.b&&c.a===t.a,vs=c=>c;function Js(c,t,e,s,i,n,r,o,h,l,a,m,u="",_=""){const E=c.GetIUsPerDecimil()*10;let d=c.GetColorMode()?a:st;const f=c.RenderSettings(),T=f instanceof ve?f:null,x=f?f.GetDefaultPenWidth():0;de(d,Jt)&&(d=We.RED);const y=new we(Ye);y.SetDefaultPenSize(x),y.SetPlotterMilsToIUfactor(E),y.SetPageNumber(n),y.SetSheetCount(r),y.SetFileName(vs(l)),y.SetSheetName(o),y.SetSheetPath(h),y.SetSheetLayer(T?T.GetLayerName():""),y.SetProject(t),y.SetIsFirstPage(m),y.SetProperties(i),y.SetVariantName(u),y.SetVariantDesc(_),y.BuildDrawItemsList(s,e);try{for(let R=y.GetFirst();R;R=y.GetNext())if(R.Type()===nt.WSG_BITMAP_T){const p=R,G=p.GetPeer().m_ImageBitmap;if(G===null)continue;G.PlotImage(c,p.GetPosition(),d,x)}for(let R=y.GetFirst();R;R=y.GetNext())if(R.Type()!==nt.WSG_BITMAP_T)switch(c.SetColor(d),R.Type()){case nt.WSG_LINE_T:{const p=R;c.SetCurrentLineWidth(Math.max(p.GetPenWidth(),x)),c.MoveTo(p.GetStart()),c.FinishTo(p.GetEnd());break}case nt.WSG_RECT_T:{const p=R;c.SetCurrentLineWidth(Math.max(p.GetPenWidth(),x)),c.MoveTo(p.GetStart()),c.LineTo({x:p.GetEnd().x,y:p.GetStart().y}),c.LineTo({x:p.GetEnd().x,y:p.GetEnd().y}),c.LineTo({x:p.GetStart().x,y:p.GetEnd().y}),c.FinishTo(p.GetStart());break}case nt.WSG_TEXT_T:{const p=R,V=p.GetDrawFont(T);let G=d;const F=p.GetShownText(!0);c.GetColorMode()&&!de(p.GetTextColor(),Jt)&&(G=p.GetTextColor());const N=Math.max(p.GetEffectiveTextPenWidth(),x),S=p.GetFontMetrics(),g=Be(V,S);if(p.IsMultilineAllowed()&&F.includes(`
`)){const A=[],L=Ue(F,`
`);p.GetLinePositions(T,A,L.length);for(let M=0;M<L.length;M++)c.Text(A[M],G,L[M],p.GetTextAngle(),p.GetTextSize(),p.GetHorizJustify(),p.GetVertJustify(),N,p.IsItalic(),p.IsBold(),!1,g,S)}else c.Text(p.GetTextPos(),G,F,p.GetTextAngle(),p.GetTextSize(),p.GetHorizJustify(),p.GetVertJustify(),N,p.IsItalic(),p.IsBold(),p.IsMultilineAllowed(),g,S);break}case nt.WSG_POLY_T:{const p=R,V=Math.max(p.GetPenWidth(),x);for(let G=0;G<p.GetPolygons().OutlineCount();++G){const F=p.GetPolygons().Outline(G),N=[];for(let S=0;S<F.PointCount();S++){const g=F.CPoint(S);N.push({x:g.x,y:g.y})}c.PlotPoly(N,b.FILLED_SHAPE,V,null)}break}default:break}}catch(R){console.error("PlotDrawingSheet(): Exception during plot.",R)}}export{es as D,vt as E,Ys as G,Ts as P,Ks as a,Js as b,zs as p};
