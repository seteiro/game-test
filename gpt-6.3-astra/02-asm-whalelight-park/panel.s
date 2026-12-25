// Five-bit glyph rows. Only ASCII signage is used in the scene.
.const
glyphs:
 .byte 14,17,19,21,25,17,14 // 0
 .byte 4,12,4,4,4,4,14
 .byte 14,17,1,2,4,8,31
 .byte 30,1,1,14,1,1,30
 .byte 2,6,10,18,31,2,2
 .byte 31,16,16,30,1,1,30
 .byte 14,16,16,30,17,17,14
 .byte 31,1,2,4,8,8,8
 .byte 14,17,17,14,17,17,14
 .byte 14,17,17,15,1,1,14
 .byte 0,4,4,0,4,4,0
 .byte 0,0,0,0,0,0,0
 .byte 2,4,8,16,8,4,2
 .byte 0,0,31,0,31,0,0
 .byte 8,4,2,1,2,4,8
 .byte 14,17,1,2,4,0,4
 .byte 0,0,0,0,0,0,0
 .byte 14,17,17,31,17,17,17 // A
 .byte 30,17,17,30,17,17,30
 .byte 15,16,16,16,16,16,15
 .byte 30,17,17,17,17,17,30
 .byte 31,16,16,30,16,16,31
 .byte 31,16,16,30,16,16,16
 .byte 15,16,16,23,17,17,15
 .byte 17,17,17,31,17,17,17
 .byte 14,4,4,4,4,4,14
 .byte 7,2,2,2,2,18,12
 .byte 17,18,20,24,20,18,17
 .byte 16,16,16,16,16,16,31
 .byte 17,27,21,21,17,17,17
 .byte 17,25,25,21,19,19,17
 .byte 14,17,17,17,17,17,14
 .byte 30,17,17,30,16,16,16
 .byte 14,17,17,17,21,18,13
 .byte 30,17,17,30,20,18,17
 .byte 15,16,16,14,1,1,30
 .byte 31,4,4,4,4,4,4
 .byte 17,17,17,17,17,17,14
 .byte 17,17,17,17,17,10,4
 .byte 17,17,17,21,21,21,10
 .byte 17,17,10,4,10,17,17
 .byte 17,17,10,4,4,4,4
 .byte 31,1,2,4,8,16,31
symbol:
 .byte 17,2,4,8,16,17,0
 .byte 0,4,4,31,4,4,0
 .byte 0,0,0,31,0,0,0
 .byte 1,1,2,4,8,16,16
 .byte 0,0,0,0,0,12,12
 .byte 0,0,0,0,0,0,0
titleText: .asciz "WHALELIGHT"
subtitle: .asciz "ASTRA / TIDAL ISLES"
quay: .asciz "TIDAL SURVEY"
paving: .asciz "LAYING PATHS"
planting: .asciz "PORT GARDENS"
sunwheel: .asciz "SOLAR WHEEL"
towerName: .asciz "STARFALL"
shellName: .asciz "SHELL CAROUSEL"
swingName: .asciz "SKY SWINGS"
trainName: .asciz "TIDE EXPRESS"
testing: .asciz "TEST RUN"
opening: .asciz "100%  GATES OPEN"
stage: .asciz "BUILD"
percent: .asciz "%"
guestsText: .asciz "GUESTS"
paidText: .asciz "SHELLS"
ridesText: .asciz "RIDES"
priceText: .asciz "FARE"
muteText: .asciz "MUTE"
musicText: .asciz "BGM OFF"
pausedText: .asciz "PAUSED"
openText: .asciz "OPEN"
stopText: .asciz "STOP"
helpText: .asciz "Q E TURN   WASD PAN   Z ZOOM   F FOLLOW   N LIGHT   M MUTE   B MUSIC   SPACE PAUSE   R REBUILD   H HIDE"
controls: .asciz "1 WHEEL      2 TOWER      3 SHELL      4 SWING      5 EXPRESS      - FARE +      NIGHT      LAUNCH      REPLAY"
angleLabel: .asciz "EAST REEF  /  02"
zoomA: .asciz "SOLAR WHEEL  /  2X"
zoomB: .asciz "TIDE EXPRESS  /  2X"
.text
.p2align 2
text5:
 // x, y, string, color, pixel scale. Clip each write independently:
 // the sign on the entrance gate can straddle a screen edge.
1:
 ldrb w5,[x2],#1
 cbz w5,9f
 sub w6,w5,#48
 cmp w6,#42
 b.hi 2f
 A x7,glyphs
 b 3f
2:
 A x7,symbol
 mov w6,#5
 cmp w5,#37
 csel w6,wzr,w6,eq
 mov w8,#1
 cmp w5,#43
 csel w6,w8,w6,eq
 mov w8,#2
 cmp w5,#45
 csel w6,w8,w6,eq
 mov w8,#3
 cmp w5,#47
 csel w6,w8,w6,eq
 mov w8,#4
 cmp w5,#46
 csel w6,w8,w6,eq
3:
 mov w8,#7
 madd x7,x6,x8,x7
 mov w8,#0
4:
 ldrb w9,[x7],#1
 mov w10,#0
5:
 tbz w9,#4,8f
 madd w11,w8,w4,w1
 madd w12,w10,w4,w0
 cmp w11,#599
 b.hs 8f
 cmp w12,#959
 b.hs 8f
 mov w13,#960
 madd w13,w11,w13,w12
 add x14,x27,x13,lsl #2
 str w3,[x14]
 cmp w4,#1
 b.eq 8f
 str w3,[x14,#4]
 add x14,x14,#3840
 stp w3,w3,[x14]
8:
 lsl w9,w9,#1
 add w10,w10,#1
 cmp w10,#5
 b.lt 5b
 add w8,w8,#1
 cmp w8,#7
 b.lt 4b
 add w0,w0,w4,lsl #2
 add w0,w0,w4,lsl #1
 b 1b
9: ret

number:
 stp x29,x30,[sp,#-32]!
 add x5,sp,#31
 strb wzr,[x5]
 mov w6,#10
1:
 udiv w7,w2,w6
 msub w8,w7,w6,w2
 add w8,w8,#48
 strb w8,[x5,#-1]!
 mov w2,w7
 cbnz w2,1b
 mov x2,x5
 bl text5
 ldp x29,x30,[sp],#32
 ret

.macro label x,y,string,c,s=1
 mov w0,#\x
 mov w1,#\y
 A x2,\string
 I w3,\c
 mov w4,#\s
 bl text5
.endm
.macro count x,y,slot,c,s=2
 mov w0,#\x
 mov w1,#\y
 get w2,\slot
 I w3,\c
 mov w4,#\s
 bl number
.endm
.macro card x,y,w,h
 mov w19,#\x
 mov w20,#\y
 R 0,2,\w,(\h-2),0x142b46
 R 0,0,(\w-2),\h,0x142b46
 R 0,0,\w,(\h-3),0x142b46
 R 0,(-\h+1),(\w-3),0,0x40728a
.endm

panel:
 enter
 mov w21,#19000
 get w26,TIME
 get w25,SHOW
 cbz w25,1f
 cmp w26,#1770
 b.lt 1f
 cmp w26,#2310
 b.ge 1f
 card 140,561,126,19
 cmp w26,#1950
 b.ge 91f
 label 38,555,angleLabel,FOAM,2
 b 9f
91:
 cmp w26,#2130
 b.ge 92f
 label 32,555,zoomA,HONEY,2
 b 9f
92:
 label 28,555,zoomB,HONEY,2
 b 9f
1:
 card 106,37,92,23
 label 64,24,titleText,MILK,2
 label 65,44,subtitle,MINT
 mov w19,#40
 mov w20,#39
 O 2,0,14,9,MINT
 O 3,4,12,5,FOAM
 L -9,0,-16,-6,MINT,2
 L -10,1,-17,4,MINT,1
 O 9,-1,2,2,INK
 L 0,-10,-4,-14,FOAM
 L 0,-10,4,-15,FOAM
 O 5,-15,1,1,FOAM
 get w8,PAUSED
 cbz w8,11f
 card 480,39,58,17
 label 445,33,pausedText,HONEY,2
11:
 get w8,MUTE
 cbz w8,12f
 label 20,66,muteText,MILK
12:
 get w8,NOBGM
 cbz w8,13f
 label 57,66,musicText,MILK
13:
 cmp w26,#OPENING
 b.ge 6f
 card 480,562,209,23
 label 289,550,stage,MINT
 count 291,564,PROG,HONEY,2
 label 320,564,percent,HONEY,2
 A x2,quay
 cmp w26,#42
 b.lt 4f
 A x2,paving
 cmp w26,#312
 b.lt 4f
 A x2,planting
 cmp w26,#432
 b.lt 4f
 A x2,sunwheel
 cmp w26,#580
 b.lt 4f
 A x2,towerName
 cmp w26,#664
 b.lt 4f
 A x2,shellName
 cmp w26,#760
 b.lt 4f
 A x2,swingName
 cmp w26,#864
 b.lt 4f
 A x2,trainName
 cmp w26,#1120
 b.lt 4f
 A x2,testing
4:
 mov w0,#357
 mov w1,#550
 I w3,MILK
 mov w4,#2
 bl text5
 mov w19,#513
 mov w20,#574
 R 0,0,156,2,0x355673
 get w3,PROG
 mov w8,#156
 mul w3,w3,w8
 mov w8,#100
 udiv w3,w3,w8
 add w0,w3,#357
 mov w1,w20
 mov w2,w21
 mov w4,#2
 I w5,MINT
 bl stamp
 b 9f
6:
 card 794,28,152,22
 label 658,15,guestsText,MINT
 count 658,29,GUESTS,MILK
 label 725,15,ridesText,MINT
 count 725,29,RIDERS,MILK
 label 792,15,paidText,MINT
 count 792,29,SALES,HONEY
 label 897,15,priceText,MINT
 count 897,29,PRICE,HONEY
 cmp w26,#1390
 b.ge 7f
 card 480,566,118,17
 label 385,560,opening,HONEY,2
 b 9f
7:
 cbz w25,8f
 cmp w26,#1650
 b.lt 9f
 cmp w26,#1770
 b.ge 9f
8:
 card 480,568,350,22
 label 149,556,controls,MILK
 label 149,576,helpText,MINT
 mov w24,#0
 get w25,CLOSED
81:
 mov w8,#78
 mov w9,#143
 madd w19,w24,w8,w9
 mov w20,#559
 tst w25,#1
 b.ne 82f
 O 0,0,2,2,MINT
 b 83f
82:
 O 0,0,2,2,CORAL
83:
 lsr w25,w25,#1
 add w24,w24,#1
 cmp w24,#5
 b.lt 81b
9: leave

