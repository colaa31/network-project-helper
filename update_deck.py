from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from xml.etree import ElementTree as ET
from xml.sax.saxutils import escape
import re

source = Path("知己酒业厂区弱电系统规划汇报.pptx")
target = Path("outputs/presentation/知己酒业弱电规划汇报_调整版.pptx")
target.parent.mkdir(parents=True, exist_ok=True)
ns = {"p": "http://schemas.openxmlformats.org/presentationml/2006/main",
      "a": "http://schemas.openxmlformats.org/drawingml/2006/main",
      "r": "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
      "pr": "http://schemas.openxmlformats.org/package/2006/relationships",
      "ct": "http://schemas.openxmlformats.org/package/2006/content-types"}
for prefix in ("p", "a", "r"):
    ET.register_namespace(prefix, ns[prefix])

def box(id, x, y, w, h, text, size=18, color="24364A", bold=False, fill=None):
    shape_fill = '<a:noFill/>' if not fill else f'<a:solidFill><a:srgbClr val="{fill}"/></a:solidFill>'
    paragraphs = []
    for line in text.split("\n"):
        paragraphs.append(f'<a:p><a:pPr/><a:r><a:rPr lang="zh-CN" sz="{size*100}" b="{int(bold)}"><a:solidFill><a:srgbClr val="{color}"/></a:solidFill><a:latin typeface="Microsoft YaHei"/><a:ea typeface="Microsoft YaHei"/></a:rPr><a:t>{escape(line)}</a:t></a:r><a:endParaRPr lang="zh-CN"/></a:p>')
    return f'''<p:sp><p:nvSpPr><p:cNvPr id="{id}" name="Text {id}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>
    <p:spPr><a:xfrm><a:off x="{x}" y="{y}"/><a:ext cx="{w}" cy="{h}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>{shape_fill}<a:ln><a:noFill/></a:ln></p:spPr>
    <p:txBody><a:bodyPr wrap="square" lIns="100000" rIns="100000" tIns="50000" bIns="50000"/><a:lstStyle/>{''.join(paragraphs)}</p:txBody></p:sp>'''

def make_slide(title, subtitle, rows, footer, widths=None):
    shapes = [
        box(2, 450000, 250000, 11200000, 600000, title, 26, "183C59", True),
        box(3, 450000, 900000, 11200000, 420000, subtitle, 13, "617284"),
    ]
    if widths:
        y = 1500000
        x0 = 500000
        for i, row in enumerate(rows):
            x = x0
            h = 480000 if i == 0 else 480000
            for j, cell in enumerate(row):
                shapes.append(box(10+i*10+j, x, y, widths[j], h, str(cell), 15 if i else 14,
                                  "FFFFFF" if i == 0 else "24364A", i == 0,
                                  "244B67" if i == 0 else ("EDF3F5" if i % 2 == 0 else "FFFFFF")))
                x += widths[j]
            y += h
    else:
        for i, line in enumerate(rows):
            shapes.append(box(10+i, 650000, 1500000+i*650000, 10800000, 590000, line, 19))
    shapes.append(box(100, 500000, 6300000, 11100000, 450000, footer, 11, "667787"))
    return ('''<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgPr><a:solidFill><a:srgbClr val="FFFFFF"/></a:solidFill><a:effectLst/></p:bgPr></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>''' + "".join(shapes) + '''</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sld>''').encode("utf-8")

overview = [
["区域","监控","AP","信息点"],
["厂房一","10","7","8"],
["厂房二","19","15","16"],
["厂房三","13","7","10"],
["仓库（三层）","12","6","18"],
["研发楼（五层）","30","10","200"],
["园区外围","15","—","—"],
["合计","99","45","252"]]
slides = {
3: make_slide("项目规模与网络方案", "全园区规划口径；原图中部分楼层为点位示意", [
"99 路监控：400万像素枪机，录像保存30天",
"45 台 Wi-Fi 7 AP，采用 AC 统一管理",
"252 个有线信息点，研发楼二楼设置单核心机房",
"接入交换机千兆上联，汇聚交换机万兆上联核心",
"厂房名称、建筑面积和各点位位置以现场复核为准"
], "说明：原稿部分平面图仅展示代表楼层，不能直接作为全园区数量汇总。"),
14: make_slide("园区点位汇总", "仓库按三层、研发楼按五层统计", overview,
               "说明：外围15路摄像机就近接入；点位位置与楼栋对应关系待现场复核。",
               [4100000,2100000,2100000,2100000]),
15: make_slide("网络建设与下一步", "按最新设备规模和网络拓扑推进深化设计", [
"单核心：研发楼二楼部署核心交换机、AC和监控平台",
"5 台汇聚交换机；30 台接入交换机",
"各接入上联 1G，汇聚至核心上联 10G",
"确认外围监控分配、PoE功率及光模块兼容性",
"复核光缆路径、录像码率、UPS续航及无线覆盖"
], "单核心及共同汇聚链路的故障影响应纳入运维预案。"),
16: make_slide("网络拓扑与接入方式", "监控、AP和办公分别接入，可共用区域汇聚", [
"厂房一：3台接入交换机分别直接连接核心",
"厂房二：A、B区共6台接入交换机，经1台汇聚上联",
"厂房三、仓库：各3台接入交换机经1台汇聚上联",
"研发楼：一、二层和三、四层分别汇聚；五层直连核心",
"无线AC接入核心，监控平台及存储接入核心网络"
], "共同汇聚及其上联故障会影响该区域的监控、无线和办公。"),
17: make_slide("核心、汇聚及接入设备", "当前方案：单核心，5台汇聚、30台接入", [
["设备","数量","主要要求"],
["核心交换机","1台","至少6个1G及5个10G业务口"],
["防火墙 / 无线AC","各1台","出口安全；AC支持45台AP"],
["汇聚交换机","5台","支持1G下联和10G上联"],
["监控PoE交换机","10台","16口8台、24口2台"],
["AP PoE交换机","10台","16口；供电匹配Wi-Fi 7 AP"],
["办公接入交换机","10台","24口5台、48口5台"]
], "机房设备及扩展端口另计；交换机PoE功率按实际设备核算。",
               [4000000,1500000,5000000]),
18: make_slide("光链路与必要配套", "以下数量以双纤光模块连接全部交换机为预算前提", [
["链路","条数 / 速率","两端模块"],
["接入至汇聚","24条 / 1G","48个千兆模块"],
["接入直连核心","6条 / 1G","12个千兆模块"],
["汇聚至核心","5条 / 10G","10个万兆模块"],
["模块合计","35条链路","千兆60个、万兆10个"],
["12芯单模光缆","900米","复核楼内外路由及余量"],
["配线及跳线","按实际配置","核对配线架、尾纤和接口"]
], "同机柜连接若改用网线或DAC，相应减少光模块；核对设备端口兼容性。",
               [4000000,2300000,4200000]),
19: make_slide("监控存储与采购确认", "400万像素枪机，99路，连续录像30天", [
"按每路平均 4 Mbps 示例，录像原始容量约 128.3 TB",
"12块16 TB组成RAID 6时，理论可用约160 TB",
"码率为示例，须结合编码、帧率和场景实测后定容量",
"外围15路逐点落实接入交换机、线长与PoE余量",
"Wi-Fi 7 AP共享所在接入交换机1G上联，需确认性能目标"
], "容量示例未计文件系统开销；硬盘方案需核实存储设备和RAID支持。")
}

with ZipFile(source) as zin:
    files = {n: zin.read(n) for n in zin.namelist()}
for n, content in slides.items():
    files[f"ppt/slides/slide{n}.xml"] = content
for n in range(16, 20):
    files[f"ppt/slides/_rels/slide{n}.xml.rels"] = files["ppt/slides/_rels/slide15.xml.rels"]

pres = ET.fromstring(files["ppt/presentation.xml"])
ids = pres.find("p:sldIdLst", ns)
rels = ET.fromstring(files["ppt/_rels/presentation.xml.rels"])
max_id = max(int(e.get("id")) for e in ids)
used = [int(x.get("Id")[3:]) for x in rels if re.fullmatch(r"rId\d+", x.get("Id", ""))]
rid = max(used) + 1
for n in range(16, 20):
    ET.SubElement(ids, f"{{{ns['p']}}}sldId", {"id": str(max_id+n-15), f"{{{ns['r']}}}id": f"rId{rid}"})
    ET.SubElement(rels, f"{{{ns['pr']}}}Relationship", {"Id": f"rId{rid}",
        "Type": ns["r"] + "/slide", "Target": f"slides/slide{n}.xml"})
    rid += 1
files["ppt/presentation.xml"] = ET.tostring(pres, encoding="utf-8", xml_declaration=True)
files["ppt/_rels/presentation.xml.rels"] = ET.tostring(rels, encoding="utf-8", xml_declaration=True)
types = ET.fromstring(files["[Content_Types].xml"])
for n in range(16,20):
    ET.SubElement(types, f"{{{ns['ct']}}}Override", {"PartName": f"/ppt/slides/slide{n}.xml",
        "ContentType": "application/vnd.openxmlformats-officedocument.presentationml.slide+xml"})
files["[Content_Types].xml"] = ET.tostring(types, encoding="utf-8", xml_declaration=True)
with ZipFile(target, "w", ZIP_DEFLATED) as zout:
    for name, content in files.items():
        zout.writestr(name, content)
with ZipFile(target) as z:
    assert z.testzip() is None
    assert len(ET.fromstring(z.read("ppt/presentation.xml")).find("p:sldIdLst", ns)) == 19
    for n in slides:
        ET.fromstring(z.read(f"ppt/slides/slide{n}.xml"))
print(str(target.resolve()))
