.include "shared.s"
.const
title: .asciz "CEDAR BAY"
subtitle: .asciz "COASTER PARK"
dollars: .asciz "$"
cashText: .asciz "CASH"
crowd: .asciz "GUESTS"
rateText: .asciz "RATING"
ticket: .asciz "TICKET"
minus: .asciz "-"
plus: .asciz "+"
rides: .asciz "RIDES"
leftBtn: .asciz "Q"
rightBtn: .asciz "E"
metres: .asciz "M"
first: .asciz "1"
second: .asciz "2"
third: .asciz "3"
r1: .asciz "PINE EXPRESS"
r2: .asciz "THUNDER RUN"
r3: .asciz "BREAKAWAY"
customName: .asciz "CUSTOM RIDE"
speedUnit: .asciz "KM/H"
gUnit: .asciz "G"
excite: .asciz "EXCITEMENT"
intensity: .asciz "INTENSITY"
nausea: .asciz "NAUSEA"
toolNames:
.ascii "STATION\0","FLAT\0   ","LIFT\0   ","DROP\0   ","LEFT\0   ","RIGHT\0  ","BOOST\0  "
.ascii "BRAKE\0  ","TREE\0   ","PATH\0   ","REMOVE\0 ","UNDO\0   ","CLEAR\0  ","RESET\0  "
hotkeys:
.ascii "S\0F\0U\0D\0J\0L\0B\0K\0T\0P\0X\0Z\0C\0R\0"
toolText: .asciz "TOOL"
qText: .asciz "QUEUE"
hText: .asciz "HEIGHT"
closedText: .asciz "CIRCUIT COMPLETE"
openText: .asciz "OPEN TRACK"
tip: .asciz "SPACE PAUSE    R RESET    M SOUND"
bad: .asciz "CHECK TRACK OR SELECT NEW STATION"
edit: .asciz "ENTER BUILD    G ROTATE    R RUN"
derail: .asciz "DERAILED!"
replay: .asciz "PRESS R TO RESET"
paused: .asciz "PAUSED"
viewTxt: .asciz "VIEW"
boxOn: .asciz "BOX ON"
boxOff: .asciz "BOX OFF"
admit: .asciz "SOLD"
.text
.p2align 2
.macro button x,y
 box \x,\y,33,28,0x112237
 box (\x+1),(\y+1),31,25,0x78b4ba
 box (\x+2),(\y+2),30,24,0x316477
 box (\x+2),(\y+24),30,2,0x204456
.endm
.macro meter y,txt,slot,ink
 label 9,\y,\txt,0xe7f4dd
 box 79,(\y-1),70,9,0x14283b
 ldr w2,[x28,#\slot]
 mov w6,#67
 mul w2,w2,w6
 mov w6,#99
 udiv w2,w2,w6
 at 80,\y
 mov w3,#6
 color w4,\ink
 bl rect
 num 156,\y,\slot,\ink,1,1
.endm
.macro nameAt xx,yy,cc
 at \xx,\yy
 adrL x2,toolNames
 add x2,x2,x21,lsl #3
 color w3,\cc
 mov w4,#1
 bl print
.endm
.globl hud
hud:
 save
 // Cursor diamond and endpoint target over the actual world.
 ldr w0,[x28,#HOVER]
 cbz w0,1f
 ldp w6,w7,[x28,#MX]
 project w19,w20,w6,w7
 ground w20,w6,w7
 wire -23,0,0,-12,0xfffdea
 wire 0,-12,23,0,0xfffdea
 wire 23,0,0,12,0xfffdea
 wire 0,12,-23,0,0xfffdea
1:
 ldr w0,[x28,#CLOSED]
 cbnz w0,3f
 ldr w0,[x28,#RUN]
 cbnz w0,3f
 ldp w6,w7,[x28,#TX]
 project w19,w20,w6,w7
 wire -23,0,0,-12,0xffdf30
 wire 0,-12,23,0,0xffdf30
 wire 23,0,0,12,0xffdf30
 wire 0,12,-23,0,0xffdf30
 ldr w6,[x28,#TH]
 mov w7,#14
 msub w22,w6,w7,w20
 mov w0,w19
 mov w1,w20
 mov w2,w19
 sub w3,w22,#9
 color w4,0xffdd30
 bl line
 mov w20,w22
 box -4,-13,9,9,0x253448
 box -3,-12,7,7,0xffda39
 ldr w6,[x28,#TD]
 ldr w7,[x28,#ANGLE]
 add w6,w6,w7
 and w6,w6,#3
 adrL x7,steps
 add x7,x7,x6,lsl #3
 ldp w6,w7,[x7]
 sub w8,w6,w7
 add w9,w6,w7
 lsl w8,w8,#4
 lsl w9,w9,#3
 add w2,w19,w8
 add w3,w20,w9
 sub w3,w3,#8
 at 0,-8
 color w4,0xffdf30
 bl line
3:
 view 0,0
 box 0,0,960,43,0x13283c
 box 0,0,960,40,0x21455b
 box 0,1,960,1,0x558995
 box 0,39,960,2,0x63b5ad
 box 0,0,181,39,0x174152
 box 0,0,5,39,0xffbc4c
 // Skyline emblem.
 box 14,29,32,3,0x50b4ac
 box 18,20,2,9,0xffe798
 box 24,12,2,17,0xffe798
 box 30,15,2,14,0xffe798
 box 36,22,2,7,0xffe798
 wire 12,27,25,9,0xff7a3f
 wire 12,26,25,8,0xffc754
 wire 25,9,41,24,0xff7a3f
 wire 25,8,41,23,0xffc754
 wire 41,24,46,19,0xff7a3f
 box 32,11,6,5,0xfc5640
 box 33,10,5,2,0xffdf88
 label 55,7,title,0xffe589,2
 label 56,26,subtitle,0x8adcd3
 box 181,4,1,31,0x63909c
 label 190,6,cashText,0x9dc8ce
 label 190,18,dollars,0x86f5a7,2
 num 202,18,CASH,0xf0ffe4,2
 label 277,6,crowd,0x9dc8ce
 num 278,18,PRESENT,0xfff7d7,2
 label 330,6,rateText,0x9dc8ce
 num 330,18,RATE,0xffcf57,2
 bl weather
 box 467,4,1,31,0x63909c
 label 522,6,ticket,0x9dc8ce
 label 519,18,dollars,0xffd278,2
 num 533,18,PRICE,0xfff6dd,2
 button 477,6
 label 488,12,minus,0xfff5c7,2
 button 562,6
 label 574,12,plus,0xfff5c7,2
 button 602,6
 button 639,6
 wire 609,19,615,13,0xffefbb
 wire 609,19,615,25,0xffefbb
 wire 610,19,616,13,0xffefbb
 wire 610,19,616,25,0xffefbb
 label 620,16,leftBtn,0xf2ffef
 wire 663,19,657,13,0xffefbb
 wire 663,19,657,25,0xffefbb
 wire 664,19,658,13,0xffefbb
 wire 664,19,658,25,0xffefbb
 label 647,16,rightBtn,0xf2ffef
 button 681,6
 button 718,6
 button 755,6
 ldr w21,[x28,#MODE]
 mov w6,#37
 mul w19,w21,w6
 box 683,8,29,23,0xe89436
 box 683,8,29,2,0xffdf6c
 view 0,0
 label 692,12,first,0xfff9d9,2
 label 729,12,second,0xfff9d9,2
 label 766,12,third,0xfff9d9,2
 button 796,6
 oval 810,17,7,7,0xffe7a3
 oval 810,17,5,5,0x224355
 wire 815,21,821,27,0xffe7a3
 wire 814,21,820,27,0xffe7a3
 box 807,17,7,1,0xffe7a3
 ldr w0,[x28,#ZOOM]
 cbnz w0,19f
 box 810,14,1,7,0xffe7a3
19:
 button 839,6
 button 876,6
 button 913,6
 // Sound, restart and pause.
 box 846,17,5,7,0xffefa5
 box 850,15,3,11,0xffefa5
 box 853,13,2,15,0xffefa5
 ldr w0,[x28,#MUTE]
 cbnz w0,4f
 wire 858,16,860,19,0xfcf7cb
 wire 860,19,858,24,0xfcf7cb
 wire 861,13,864,19,0xfcf7cb
 wire 864,19,861,27,0xfcf7cb
 b 5f
4:
 wire 858,16,864,23,0xff8555
 wire 858,23,864,16,0xff8555
5:
 box 886,14,13,3,0xfff3c4
 box 896,14,3,13,0xfff3c4
 box 886,24,13,3,0xfff3c4
 wire 884,15,889,11,0xfff3c4
 wire 884,15,889,19,0xfff3c4
 ldr w0,[x28,#RUN]
 cbz w0,6f
 box 923,13,5,15,0xffe48d
 box 932,13,5,15,0xffe48d
 b 7f
6:
 box 923,12,4,16,0x94ef98
 box 927,14,4,12,0x94ef98
 box 931,16,3,8,0x94ef98
 box 934,18,3,4,0x94ef98
7:
 view 12,55
 box 2,2,189,145,0x172e40
 box 0,0,189,145,0xb4d7c8
 box 1,1,187,143,0x244657
 box 2,2,185,22,0x257885
 box 3,3,183,1,0x56a2a3
 ldr w0,[x28,#DIRTY]
 adrL x2,customName
 cbnz w0,8f
 adrL x2,r1
 cbz w21,8f
 adrL x2,r2
 cmp w21,#1
 b.eq 8f
 adrL x2,r3
8:
 at 9,6
 color w3,0xfff6cd
 mov w4,#2
 bl print
 box 170,8,9,9,0x102e43
 ldr w0,[x28,#CLOSED]
 cbz w0,18f
 box 171,9,7,7,0x93f5a0
 b 19f
18:
 box 171,9,7,7,0xff975a
19:
 // While following the unloading platform display that train's telemetry.
 ldr w0,[x28,#ZOOM]
 cbz w0,30f
 ldr w0,[x28,#SECOND]
 cbz w0,30f
 ldr w0,[x28,#STOP2]
 cbz w0,30f
 num 8,31,SPEED2,0xffdf64,2
 num 79,31,HEIGHT2,0x90efd5,2
 num 126,31,FORCE2,0xfff7d9,2,1
 b 31f
30:
 num 8,31,SPEED,0xffdf64,2
 num 79,31,HEIGHTM,0x90efd5,2
 num 126,31,FORCE,0xfff7d9,2,1
31:
 label 45,38,speedUnit,0xb9d5cd
 label 104,38,metres,0xb9d5cd
 label 176,38,gUnit,0xb9d5cd
 box 7,50,174,1,0x4d7180
 meter 57,excite,EXC,0x78eda0
 meter 73,intensity,INTEN,0xffbd58
 meter 89,nausea,NAUSEA,0xfa8172
 bl signals
 bl ticker
 view 0,512
 box 0,0,960,88,0x13293d
 box 0,1,960,2,0x82bdba
 box 0,3,960,21,0x224657
 label 14,10,toolText,0x99c5c7
 ldr w21,[x28,#TOOL]
 nameAt 53,10,0xffdb70
 label 155,10,qText,0x99c5c7
 num 195,10,QUEUE,0xffffff
 label 252,10,hText,0x99c5c7
 num 298,10,TH,0xffecb0
 label 539,10,viewTxt,0x99c5c7
 at 569,10
 ldr w2,[x28,#ANGLE]
 add w2,w2,#1
 color w3,0xffedd0
 mov w4,#1
 mov w5,#0
 bl number
 label 598,10,admit,0x99c5c7
 num 628,10,SERVED,0xffedc5
 ldr w6,[x28,#AMBIENCE]
 ldr w7,[x28,#MUTE]
 bic w6,w6,w7
 cbz w6,21f
 label 674,10,boxOn,0x93f5ad
 b 22f
21:
 label 674,10,boxOff,0xbaceda
22:
 ldr w0,[x28,#CLOSED]
 cbz w0,9f
 label 389,10,closedText,0x8af5ae
 b 10f
9:
 label 389,10,openText,0xffbe6c
10:
 ldr w0,[x28,#NOTICE]
 cbz w0,11f
 label 739,10,bad,0xff9463
 b 12f
11:
 ldr w0,[x28,#RUN]
 cbz w0,13f
 label 739,10,tip,0xffedc5
 b 12f
13:
 label 739,10,edit,0xffedc5
12:
 view 5,539
 mov w21,#0
Ltools:
 box 0,0,66,57,0x5b7480
 box 0,0,65,55,0xd4e7da
 box 2,2,63,52,0x93b3b6
 box 2,2,61,50,0xaac6c2
 ldr w6,[x28,#TOOL]
 cmp w6,w21
 b.ne 1f
 box 0,0,66,57,0xe69a3a
 box 2,2,62,53,0xffdd76
 box 3,3,60,2,0xbf7430
1:
 at 6,6
 adrL x2,hotkeys
 add x2,x2,x21,lsl #1
 color w3,0x42606a
 mov w4,#1
 bl print
 adrL x2,toolNames
 add x2,x2,x21,lsl #3
 mov w0,#0
2:
 ldrb w1,[x2,x0]
 cbz w1,3f
 add w0,w0,#1
 b 2b
3:
 mov w6,#3
 mov w7,#33
 msub w0,w0,w6,w7
 add w0,w19,w0
 add w1,w20,#43
 color w3,0x142c41
 mov w4,#1
 bl print
 add w19,w19,#32
 add w20,w20,#23
 bl icon
 sub w20,w20,#23
 add w19,w19,#36
 add w21,w21,#1
 cmp w21,#14
 b.lt Ltools
 ldr w0,[x28,#AIR]
 cmp w0,#28
 b.lo 4f
 view 372,428
 box 0,0,215,52,0x44293d
 box 2,2,211,48,0xe45238
 box 4,4,207,44,0x902f3e
 label 53,10,derail,0xffe677,2
 label 59,33,replay,0xfff4cc
 b 5f
4:
 ldr w0,[x28,#RUN]
 cbnz w0,5f
 view 434,454
 box 0,0,92,29,0x163447
 label 11,7,paused,0xffd567,2
5: restore

icon:
 save
 cbnz w21,1f
 box -13,-5,27,17,0x633646
 box -11,-4,23,15,0xd46340
 box -6,1,12,11,0x20394b
 box -15,-8,31,5,0xe54a3c
 box -11,-12,23,5,0xfa7250
 box -3,-11,6,8,0xffec9a
 box -11,-10,4,7,0xffec9a
 box 8,-10,4,7,0xffec9a
 restore
1:
 cmp w21,#8
 b.ge Ldecor
 cmp w21,#4
 b.eq Lturn
 cmp w21,#5
 b.eq Lturn
 mov w22,#0
 cmp w21,#2
 b.ne 2f
 mov w22,#11
2:
 cmp w21,#3
 b.ne 3f
 mov w22,#-11
3:
 mov w23,#-15
4:
 mov w6,#15
 mul w7,w22,w23
 sdiv w7,w7,w6
 mov w24,w20
 sub w20,w20,w7
 add w19,w19,w23
 add w6,w23,#15
 and w6,w6,#7
 cmp w6,#3
 b.hs 5f
 box -1,-7,3,15,0x593f39
 box 0,-7,1,15,0xe6a85c
5:
 box 0,-6,1,4,0x8b3440
 box 0,-6,1,2,0xff683b
 box 0,3,1,4,0x8b3440
 box 0,3,1,2,0xff683b
 sub w19,w19,w23
 mov w20,w24
 add w23,w23,#1
 cmp w23,#16
 b.lt 4b
 cmp w21,#6
 b.ne 6f
 box -6,-3,10,7,0x00abcb
 box 3,-5,3,11,0x093e65
 box 6,-3,3,7,0x093e65
 box 9,-1,3,3,0x093e65
6:
 cmp w21,#7
 b.ne 7f
 box -6,-10,5,20,0x24334a
 box 2,-10,5,20,0x24334a
7: restore
Lturn:
 box -3,0,7,14,0x573847
 box -2,-1,5,13,0xe95435
 box -1,-6,4,8,0xe95435
 cmp w21,#4
 b.ne 1f
 box -12,-9,14,6,0x6b3243
 box -12,-10,14,5,0xf25535
 box -11,-14,3,13,0x8c3241
 box -14,-12,3,9,0x8c3241
 box -17,-10,3,5,0x8c3241
 restore
1:
 box 0,-9,14,6,0x6b3243
 box 0,-10,14,5,0xf25535
 box 10,-14,3,13,0x8c3241
 box 13,-12,3,9,0x8c3241
 box 16,-10,3,5,0x8c3241
 restore
Ldecor:
 cmp w21,#8
 b.ne 1f
 add w20,w20,#15
 mov w1,#16384
 bl tree
 restore
1:
 cmp w21,#9
 b.ne 2f
 wire -15,6,2,-8,0x914733
 box -12,1,25,8,0xb37546
 box -11,-1,23,6,0xffca77
 box -8,-10,16,7,0xa96641
 box -7,-11,14,5,0xf0b56c
 box -16,9,32,4,0xffdf9c
 restore
2:
 cmp w21,#10
 b.ne 3f
 wire -11,12,10,-9,0x654138
 wire -9,12,12,-9,0x654138
 wire -10,12,11,-9,0xe39d52
 wire -2,-13,15,4,0x263950
 wire -4,-12,13,5,0x263950
 wire -3,-13,14,4,0x546679
 restore
3:
 cmp w21,#11
 b.ne 4f
 box 7,-4,6,16,0x265775
 box -9,-9,19,6,0x265775
 box -10,-13,4,15,0x265775
 box -14,-10,4,9,0x265775
 box -17,-8,4,5,0x265775
 restore
4:
 cmp w21,#12
 b.ne 5f
 box -9,-7,19,20,0x753544
 box -8,-7,16,18,0xe24e39
 box -12,-11,24,4,0x883447
 box -4,-14,8,3,0x883447
 box -4,-4,2,12,0xffb678
 box 2,-4,2,12,0xffb678
 restore
5:
 box -10,-12,6,25,0x165548
 box -4,-9,5,19,0x13734a
 box 1,-6,5,13,0x138153
 box 6,-3,5,7,0x159259
 box 11,-1,4,3,0x159259
 restore
