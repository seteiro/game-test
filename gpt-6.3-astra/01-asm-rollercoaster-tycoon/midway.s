.include "shared.s"
.const
entryLabel: .asciz "IN"
exitLabel: .asciz "OUT"
airLabel: .asciz "POP"
foodLabel: .asciz "GRILL"
// Miniature orbit, one signed coordinate pair per carousel phase.
orbit:
.byte 30,0,29,2,28,4,25,6,21,8,17,10,11,11,6,11
.byte 0,12,-6,11,-11,11,-17,10,-21,8,-25,6,-28,4,-29,2
.byte -30,0,-29,-2,-28,-4,-25,-6,-21,-8,-17,-10,-11,-11,-6,-11
.byte 0,-12,6,-11,11,-11,17,-10,21,-8,25,-6,28,-4,29,-2
.text
.p2align 2
.macro site gx,gy,id
 mov w6,#\gx
 mov w7,#\gy
 project w1,w2,w6,w7
 ground w2,w6,w7
 add w0,w2,#1
 mov w3,#\id
 mov w4,#0
 bl queue
.endm
.globl scenery
scenery:
 save
 site 14,0,4
 site 11,21,5
 site 15,2,6
 site 11,16,6
 site 6,20,11
 site 20,7,12
 site 12,19,13
 site 1,10,14
 site 8,15,10
 site 6,10,10
 site 14,10,10
 site 10,20,10
 site 12,21,10
 site 16,15,10
 ldr w6,[x28,#COUNT]
 cbz w6,9f
 // The blue entry and red exit occupy opposite ends of the platform.
 ldp w6,w7,[x28,#SX]
 sub w6,w6,#1
 add w7,w7,#1
 project w1,w2,w6,w7
 mov w0,w2
 mov w3,#7
 mov w4,#0
 bl queue
 ldp w6,w7,[x28,#SX]
 sub w6,w6,#1
 sub w7,w7,#1
 project w1,w2,w6,w7
 mov w0,w2
 mov w3,#7
 mov w4,#1
 bl queue
 mov w21,#0
1:
 mov w0,w21
 bl lineup
 mov w22,w8
 mov w23,w9
 // Fenced queue on the path beside the station.
 add w0,w19,#4
 sub w1,w20,#3
 add w2,w0,w22
 add w3,w1,w23
 color w4,0x6e4233
 bl line
 add w0,w19,#4
 sub w1,w20,#5
 add w2,w0,w22
 add w3,w1,w23
 color w4,0xffedaf
 bl line
 tbz w21,#0,2f
 box 3,-6,3,9,0x754339
 box 3,-6,1,8,0xffb560
 box 3,-7,3,2,0xffe2a0
2:
 add w21,w21,#1
 cmp w21,#14
 b.lo 1b
9: restore

.globl kiosk
kiosk:
 save
 mov w21,w1
 oval 2,0,17,5,0x5b7240
 box -14,-29,29,30,0x392d3e
 box -12,-26,25,25,0xffcf81
 box -10,-24,21,22,0x945238
 box -7,-19,15,19,0x223d50
 box -7,-16,2,12,0x4e7b86
 box -16,-29,33,15,0x253352
 cbnz w21,1f
 box -15,-28,31,12,0x1769bd
 box -17,-31,35,4,0x16b7f5
 box -13,-35,27,5,0x1299d3
 box -8,-38,17,4,0x3ed0ff
 label -5,-25,entryLabel,0xfff8cd
 b 2f
1:
 box -15,-28,31,12,0xbf3136
 box -17,-31,35,4,0xfb6052
 box -13,-35,27,5,0xf34a36
 box -8,-38,17,4,0xff8d54
 label -8,-25,exitLabel,0xfff7c1
2:
 box -3,-41,7,4,0xffd95b
 box -13,-16,3,16,0xfff4bc
 box 10,-16,3,16,0xfff4bc
 box -17,-31,34,1,0xffe9a2
 restore

.globl attraction
attraction:
 save
 cmp w0,#11
 b.eq Lround
 cmp w0,#12
 b.eq Ltower
 mov w21,w0
 oval 0,0,18,5,0x5b7c37
 box -14,-26,29,27,0x522e42
 box -12,-24,25,23,0xdd6a45
 box -11,-21,23,13,0x214357
 box -16,-8,33,3,0xffc673
 box -16,-27,33,5,0x9e323f
 box -17,-29,35,4,0xffd75b
 cmp w21,#13
 b.ne Lfood
 label -8,-18,airLabel,0xffdc88
 wire -9,-28,-14,-44,0x673247
 wire -6,-27,4,-51,0x673247
 wire 0,-27,12,-43,0x673247
 oval -12,-44,7,10,0xaf2152
 oval -12,-46,6,8,0xff426e
 oval 12,-43,7,10,0x1357ac
 oval 12,-45,6,8,0x38d4fa
 oval 0,-52,7,10,0xc67a2a
 oval 0,-54,6,8,0xffc22a
 box -15,-51,3,3,0xffebda
 box -3,-60,3,3,0xfff5b8
 box 9,-50,3,3,0xe3ffff
 restore
Lfood:
 box -16,-21,33,12,0x283340
 label -14,-19,foodLabel,0xffe898
 oval 0,-33,16,6,0xc46836
 box -17,-36,35,5,0x672f32
 box -16,-38,33,3,0x60ad31
 oval 0,-40,15,6,0xffac46
 box -10,-42,3,1,0xffe184
 box 1,-44,2,2,0xffeda7
 box 6,-41,2,1,0xffdb87
 restore
Ltower:
 oval 0,0,29,8,0x4d703d
 oval 0,-3,28,7,0x483349
 oval 0,-6,27,7,0xeb8e43
 box -8,-121,17,115,0x3d4055
 box -7,-120,5,113,0x6998a1
 box 3,-120,4,113,0x284965
 mov w22,w20
 mov w21,#9
1:
 sub w20,w20,#12
 wire -7,-6,6,5,0xf7dfb5
 wire 6,-6,-7,5,0x8bc1cc
 box -9,-6,19,2,0x3f7890
 subs w21,w21,#1
 b.ne 1b
 mov w20,w22
 box -11,-125,23,9,0x6b273a
 box -10,-125,21,6,0xe04b40
 box -12,-127,25,3,0xffc44b
 box -6,-131,13,4,0xff6c40
 box -1,-136,3,5,0xffdb50
 // Winch, hold, accelerated freefall and station dwell.
 ldr w6,[x28,#TICK]
 and w6,w6,#255
 lsr w7,w6,#1
 cmp w6,#176
 b.lt 3f
 mov w7,#88
 cmp w6,#190
 b.lt 3f
 sub w6,w6,#190
 mul w6,w6,w6
 sub w7,w7,w6,lsr #4
 cmp w7,#0
 csel w7,w7,wzr,gt
3:
 sub w20,w20,w7
 box -21,-22,43,13,0x392b42
 box -20,-21,41,9,0xe84035
 box -21,-16,43,4,0xffbd30
 sub w19,w19,#16
 mov w21,#5
4:
 box -3,-27,6,6,0xfcc279
 box -3,-28,6,2,0x693042
 box -2,-22,5,5,0x2c6695
 box -2,-13,2,6,0x27364c
 box 1,-13,2,6,0x27364c
 add w19,w19,#8
 subs w21,w21,#1
 b.ne 4b
 restore
Lround:
 oval 0,0,47,18,0x375965
 oval 0,-4,46,17,0x883841
 oval 0,-7,45,16,0xffc954
 oval 0,-9,42,15,0xb95346
 oval 0,-10,39,13,0xffda84
 box -6,-50,13,40,0x914553
 box -5,-48,5,38,0xffcf68
 mov w24,w19
 mov w25,w20
 mov w21,#0
 adrL x26,orbit
5:
 ldr w6,[x28,#TICK]
 add w6,w6,w21,lsl #4
 ubfx w6,w6,#2,#5
 add x7,x26,x6,lsl #1
 ldrsb w8,[x7]
 ldrsb w9,[x7,#1]
 add w19,w24,w8
 add w20,w25,w9
 box -1,-44,2,32,0x7f483a
 box 0,-44,1,30,0xffdc6a
 ldr w6,[x28,#TICK]
 add w6,w6,w21,lsl #4
 ubfx w6,w6,#3,#2
 sub w20,w20,w6
 box -6,-20,13,6,0x613644
 box -5,-21,11,5,0xfff4ce
 box 3,-24,5,6,0xfff6cf
 box 4,-24,2,2,0x34303e
 box -3,-22,5,4,0x228ba9
 box -5,-16,2,4,0x71353d
 box 3,-16,2,4,0x71353d
 box -2,-26,4,5,0xe84751
 box -2,-30,4,4,0xffce8f
 box -2,-31,4,2,0x503947
 add w21,w21,#1
 cmp w21,#8
 b.lo 5b
 mov w19,w24
 mov w20,w25
 oval 0,-46,48,12,0x652d49
 oval 0,-49,47,11,0xf7bd44
 mov w21,#-46
6:
 cmp w21,#0
 cneg w7,w21,lt
 add w2,w19,w21
 sub w3,w20,#39
 sub w3,w3,w7,lsr #2
 at 0,-73
 color w4,0xffed9c
 add w6,w21,#46
 mov w7,#9
 udiv w6,w6,w7
 tbz w6,#0,7f
 color w4,0xe63747
7:
 bl line
 add w21,w21,#1
 cmp w21,#46
 b.le 6b
 oval 0,-72,10,4,0xffbf29
 box -1,-90,2,17,0x6f413c
 box 1,-89,14,7,0xd82e4d
 box 1,-89,10,4,0xff4b53
 box -2,-92,4,4,0xffe164
 restore
