// Every machine has an independent tick counter. A stop freezes its
// geometry and admission, never the construction timeline.
rides:
 enter
 get w19,TIME
 cmp w19,#432
 b.lt 1f
 bl wheel
 cmp w19,#580
 b.lt 1f
 bl beacon
 cmp w19,#664
 b.lt 1f
 mov w0,#0
 bl roundRide
 cmp w19,#760
 b.lt 1f
 mov w0,#1
 bl roundRide
 cmp w19,#864
 b.lt 1f
 bl express
1: leave

// Radial coordinates for an inclined Ferris wheel, radius 83.
.macro rim angle,rx,ry,rz
 sine w0,\angle,\rx
 sine w1,\angle,\ry
 sine w2,\angle,\rz,256
 add w0,w0,w19
 add w1,w1,w20
 add w2,w2,#105
.endm
.macro wheelLeg x,y,endx,endy,c,r
 add w0,w19,#\x
 add w1,w20,#\y
 mov w2,#6
 add w3,w19,#\endx
 add w4,w20,#\endy
 mov w5,#105
 project w0,w1,w2
 project w3,w4,w5
 add w2,w2,#(8-2*\r)
 add w5,w5,#(8-2*\r)
 I w6,\c
 mov w7,#\r
 bl stroke
.endm
wheel:
 enter
 mov w19,#-214
 mov w20,#-146
 D 4,73,0x287559
 D 6,69,INK
 D 9,68,0xe08148
 D 11,66,MILK
 D 12,58,0x37bcb8
 D 13,47,0x217899
 get w26,TIME
 subs w26,w26,#442
 b.lt 8f
 wheelLeg -36,-49,5,-15,INK,4
 wheelLeg 46,-21,5,-15,INK,4
 wheelLeg -36,-49,5,-15,BLUE,2
 wheelLeg 46,-21,5,-15,BLUE,2
 cmp w26,#12
 b.lt 8f
 get w25,PHASE
 lsr w25,w25,#1
 mov w24,#0
1:
 // Arc, inner ring and alternating cross ties.
 add w23,w25,w24
 rim w23,79,25,83
 mov w3,w0
 mov w4,w1
 mov w5,w2
 add w22,w23,#8
 rim w22,79,25,83
 I w6,ROSE
 mov w7,#3
 bl wire
 rim w23,79,25,83
 mov w3,w0
 mov w4,w1
 mov w5,w2
 rim w22,79,25,83
 I w6,SUNSET
 mov w7,#1
 bl wire
 rim w23,69,22,73
 mov w3,w0
 mov w4,w1
 mov w5,w2
 rim w22,69,22,73
 I w6,CORAL
 mov w7,#1
 bl wire
 tst w24,#15
 b.ne 4f
 rim w23,79,25,83
 mov w3,w0
 mov w4,w1
 mov w5,w2
 add w22,w23,#16
 rim w22,69,22,73
 I w6,HONEY
 mov w7,#0
 bl wire
 rim w23,79,25,83
 project w0,w1,w2
 add w2,w2,#7
 mov w3,#1
 mov w4,#1
 I w5,LEMON
 bl oval
 tst w24,#31
 b.ne 4f
 rim w23,69,22,73
 mov w3,w19
 mov w4,w20
 mov w5,#105
 I w6,MILK
 mov w7,#0
 bl wire
 tst w24,#63
 b.ne 4f
 rim w23,79,25,83
 mov w3,w19
 mov w4,w20
 mov w5,#105
 I w6,GOLD
 mov w7,#1
 bl wire
 rim w23,79,25,83
 mov w3,w24
 bl cabin
4:
 add w24,w24,#8
 cmp w24,#1024
 b.ge 5f
 sub w8,w26,#12
 cmp w24,w8,lsl #3
 b.le 1b
5:
 wheelLeg -47,23,-6,18,INK,4
 wheelLeg 35,51,-6,18,INK,4
 wheelLeg -47,23,-6,18,HONEY,2
 wheelLeg 35,51,-6,18,HONEY,2
 wheelLeg -46,23,-5,18,MILK,0
 wheelLeg 36,51,-5,18,MILK,0
 mov w0,w19
 mov w1,w20
 mov w2,#105
 anchor
 add w21,w21,#27
 O 0,0,19,19,INK
 O 0,0,17,17,CORAL
 O 0,0,14,14,HONEY
 O 0,0,11,11,0x13688a
 L 0,-9,0,9,IVORY,1
 L -9,0,9,0,IVORY,1
 L -5,-5,5,5,LEMON
 L -5,5,5,-5,LEMON
 O 0,0,4,4,LEMON
8: leave
cabin:
 enter
 mov w24,w3
 anchor
 add w21,w21,#3
 R 0,2,1,3,INK
 R 0,9,7,5,INK
 O 0,13,7,4,INK
 R 0,8,5,3,0x38698a
 R -4,8,0,3,FOAM
 R 0,8,0,3,MILK
 tbz w24,#6,1f
 O 0,13,6,3,CORAL
 R 0,4,7,1,CORAL
 b 2f
1:
 O 0,13,6,3,MINT
 R 0,4,7,1,MINT
2:
 R 0,11,6,0,MILK
 R 0,3,5,0,IVORY
 R 0,14,2,0,LEMON
 get w8,ABOARD
 cmp w8,w24,lsr #6
 b.le 3f
 O 2,8,1,1,0xffbd82
 R 2,6,1,0,INK
3: leave

beacon:
 enter
 mov w19,#0
 mov w20,#-253
 D 4,59,0x498956
 D 7,53,INK
 D 9,52,0xde6742
 D 11,50,HONEY
 D 12,47,0x1aa8a5
 D 13,39,0x277b99
 get w26,TIME
 sub w26,w26,#580
 lsl w26,w26,#1
 mov w22,#16
1:
 cmp w22,w26
 b.gt 9f
 mov w0,w19
 mov w1,w20
 mov w2,w22
 project w0,w1,w2
 mov w3,#14
 mov w4,#7
 I w5,ROSE
 I w6,0xefebcf
 tst w22,#16
 csel w5,w5,w6,eq
 bl deck
 add w22,w22,#1
 cmp w22,#142
 b.lt 1b
 pole -14,0,16,141,INK,1
 pole 14,0,16,141,INK,1
 pole 0,-14,16,141,INK,1
 pole 0,14,16,141,INK,1
 pole 0,15,16,141,MILK,0
 pole 15,0,16,141,MILK,0
 pole -15,0,16,141,MILK,0
 pole 0,-15,16,141,MILK,0
 get w8,DARK
 cmp w8,#100
 b.lt 19f
 pole 0,16,16,141,ICE,0
 pole 16,0,16,141,ICE,0
 pole -16,0,16,141,ICE,0
 pole 0,-16,16,141,ICE,0
19:
 D 143,23,INK
 D 146,23,HONEY
 D 148,19,CORAL
 mov w0,w19
 mov w1,w20
 mov w2,#148
 bl lighthouse
 get w22,HEIGHT
 mov w23,#0
2:
 sine w0,w23,25
 sine w1,w23,25,256
 add w1,w1,w20
 mov w2,w22
 project w0,w1,w2
 mov w3,#8
 mov w4,#6
 I w5,INK
 bl oval
 sine w0,w23,25
 sine w1,w23,25,256
 add w1,w1,w20
 mov w2,w22
 project w0,w1,w2
 mov w3,#7
 mov w4,#4
 I w5,0x2bced0
 I w6,HONEY
 tst w23,#64
 csel w5,w5,w6,eq
 bl oval
 get w8,ABOARD+4
 cmp w8,w23,lsr #6
 b.le 4f
 sine w0,w23,25
 sine w1,w23,25,256
 add w1,w1,w20
 add w2,w22,#6
 project w0,w1,w2
 mov w3,#3
 mov w4,#3
 I w5,MILK
 bl oval
4:
 add w23,w23,#64
 cmp w23,#1024
 b.lt 2b
9: leave
lighthouse:
 enter
 anchor
 add w21,w21,#10
 R 0,-8,12,8,INK
 R 0,-8,10,6,LEMON
 R 0,-8,2,6,IVORY
 R -5,-8,0,6,GOLD
 R 5,-8,0,6,GOLD
 O 0,-16,16,4,INK
 O 0,-18,14,4,CORAL
 O 0,-21,9,3,SUNSET
 R 0,-25,1,4,INK
 O 0,-30,3,3,NEON
 leave

// Both machines share a striped conical canvas. The slower machine's
// cam lifts each horse. The fast one swings gondolas on trailing cables.
roundRide:
 enter
 mov w26,w0
 mov w19,#-174
 mov w20,#121
 mov w23,#59
 get w24,PHASE+8
 get w25,TIME
 sub w25,w25,#664
 cbz w26,1f
 mov w19,#177
 mov w20,#130
 mov w23,#85
 get w24,PHASE+12
 sub w25,w25,#96
1:
 D 4,76,0x528752
 D 6,71,INK
 D 8,70,0xc96042
 D 10,69,HONEY
 D 12,66,0xffecb1
 D 13,61,0x269299
 D 14,56,0x51d5c2
 D 15,44,0xf3bf75
 D 16,33,0xcd7041
 cmp w25,#10
 b.lt 9f
 mov w0,w19
 mov w1,w20
 mov w2,#16
 mov w3,w0
 mov w4,w1
 mov w5,w23
 I w6,INK
 mov w7,#6
 bl wire
 mov w0,w19
 mov w1,w20
 mov w2,#16
 mov w3,w0
 mov w4,w1
 mov w5,w23
 I w6,HONEY
 mov w7,#4
 bl wire
 cmp w25,#20
 b.lt 9f
 mov w22,#0
2:
 sub w8,w25,#20
 cmp w22,w8,lsl #4
 b.gt 9f
 mov w9,#59
 cbz w26,3f
 mov w9,#34
3:
 add w8,w22,w24
 sinr w0,w8,w9
 sinr w1,w8,w9,256
 add w0,w0,w19
 add w1,w1,w20
 mov w2,w23
 mov w3,w19
 mov w4,w20
 add w5,w23,#34
 I w6,MILK
 I w10,CORAL
 cbz w26,31f
 I w10,0x5555bf
31:
 tst w22,#64
 csel w6,w6,w10,eq
 mov w7,#1
 bl wire
 get w8,DARK
 cmp w8,#128
 b.lt 32f
 tst w22,#63
 b.ne 32f
 mov w9,#59
 cbz w26,33f
 mov w9,#34
33:
 add w8,w22,w24
 sinr w0,w8,w9
 sinr w1,w8,w9,256
 add w0,w0,w19
 add w1,w1,w20
 add w2,w23,#3
 mov w3,w19
 mov w4,w20
 add w5,w23,#37
 I w6,LEMON
 mov w7,#0
 bl wire
32:
 tst w22,#15
 b.ne 5f
 mov w9,#59
 cbz w26,4f
 mov w9,#34
4:
 add w8,w22,w24
 sinr w0,w8,w9
 sinr w1,w8,w9,256
 add w0,w0,w19
 add w1,w1,w20
 mov w2,w23
 project w0,w1,w2
 add w2,w2,#2
 add w1,w1,#2
 mov w3,#4
 mov w4,#3
 I w5,GOLD
 bl oval
 // front edge lights
 mov w9,#59
 cbz w26,41f
 mov w9,#34
41:
 add w8,w22,w24
 sinr w0,w8,w9
 sinr w1,w8,w9,256
 add w0,w0,w19
 add w1,w1,w20
 mov w2,w23
 project w0,w1,w2
 add w2,w2,#3
 add w1,w1,#2
 mov w3,#1
 mov w4,#1
 I w5,LEMON
 bl oval
5:
 add w22,w22,#4
 cmp w22,#1024
 b.lt 2b
 mov w0,w19
 mov w1,w20
 add w2,w23,#34
 bl pennant
 mov w22,#0
6:
 add w8,w24,w22
 cbnz w26,7f
 sine w0,w8,47
 sine w1,w8,47,256
 add w0,w0,w19
 add w1,w1,w20
 mov w2,#16
 mov w3,w0
 mov w4,w1
 mov w5,w23
 I w6,INK
 mov w7,#0
 bl wire
 add w8,w24,w22
 sine w0,w8,47
 sine w1,w8,47,256
 add w0,w0,w19
 add w1,w1,w20
 add w8,w8,w24,lsl #1
 sine w2,w8,5
 add w2,w2,#30
 mov w3,w22
 bl horse
 b 8f
7:
 sine w0,w8,32
 sine w1,w8,32,256
 add w0,w0,w19
 add w1,w1,w20
 mov w2,w23
 sub w8,w8,#46
 mov w9,#33
 cmp w24,#64
 csel w9,w24,wzr,lt
 lsr w9,w9,#1
 mov w10,#32
 csel w9,w9,w10,lt
 add w9,w9,#33
 sinr w3,w8,w9
 sinr w4,w8,w9,256
 add w3,w3,w19
 add w4,w4,w20
 sub w5,w9,#33
 add w5,w5,#30
 sub w5,w5,w5,lsr #2
 sub sp,sp,#16
 stp w3,w4,[sp]
 str w5,[sp,#8]
 I w6,INK
 mov w7,#0
 bl wire
 ldp w0,w1,[sp]
 ldr w2,[sp,#8]
 add sp,sp,#16
 mov w3,w22
 bl chair
8:
 add w22,w22,#64
 cmp w22,#1024
 b.lt 6b
9: leave
pennant:
 enter
 anchor
 R 0,-8,1,9,INK
 O 0,-1,6,4,HONEY
 R 6,-16,5,3,CORAL
 R 13,-15,3,2,SUNSET
 R 4,-16,1,1,IVORY
 O 0,-20,2,2,LEMON
 leave
chair:
 enter
 mov w24,w3
 anchor
 O 0,1,7,4,INK
 tbz w24,#6,1f
 R 0,1,5,2,CORAL
 b 2f
1:
 R 0,1,5,2,HONEY
2:
 R 0,0,5,0,IVORY
 get w8,ABOARD+12
 cmp w8,w24,lsr #6
 b.le 3f
 O 0,-4,3,3,0xfca467
 R 0,-7,2,1,INK
3: leave
horse:
 enter
 mov w24,w3
 anchor
 O 0,0,7,4,ROSE
 O 0,-1,6,3,MILK
 O 5,-5,3,4,HONEY
 R 7,-6,2,1,MILK
 R 5,-6,0,0,INK
 R 0,-3,2,2,CORAL
 R -4,4,1,2,HONEY
 R 4,4,1,2,HONEY
 get w8,ABOARD+8
 cmp w8,w24,lsr #6
 b.le 1f
 R -1,-6,2,2,0x2ca3b9
 O -1,-10,2,2,0xffcb89
 R -1,-12,2,0,INK
1: leave
