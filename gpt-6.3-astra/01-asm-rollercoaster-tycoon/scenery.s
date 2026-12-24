.include "shared.s"
.const
gateTitle: .asciz "CEDAR BAY"
kioskName: .asciz "SODA"
rideSign: .asciz "BOARD"
.text
.p2align 2
.globl tree
tree:
 save
 mov w21,w1
 ubfx w22,w21,#13,#2
 cmp w22,#3
 b.eq Lbush
 box -2,-16,5,17,0x533e33
 box -1,-14,2,14,0xbd7843
 box 1,-12,1,13,0x835432
 cbnz w22,Lpine
 // Broadleaf clusters.
 oval 0,-19,14,11,0x215538
 oval 4,-22,11,10,0x31763b
 oval -7,-20,9,8,0x468c36
 oval -2,-28,10,9,0x327236
 oval -3,-27,10,8,0x64a936
 oval 7,-23,6,6,0x559836
 oval -10,-21,6,5,0x74bb39
 oval -6,-30,7,5,0x92c839
 box -8,-34,5,2,0xc1d944
 box 4,-28,4,2,0xa2ce39
 box -12,-24,4,2,0xbad84a
 box -8,-18,3,1,0xa3ce43
 box 2,-20,3,2,0x73bb39
 box 9,-23,2,2,0x75b838
 b LtreeDone
Lpine:
 mov w23,#13
 cmp w22,#2
 b.ne 1f
 sub w23,w23,#3
1:
 sub w20,w20,#7
 mov w24,#4
2:
 // Jagged spruce boughs with two shaded faces and a sunlit rim.
 mov w25,#0
3:
 sub w0,w19,w25
 sub w1,w20,w23
 add w1,w1,w25
 lsl w2,w25,#1
 add w2,w2,#1
 mov w3,#3
 color w4,0x184e3e
 bl rect
 sub w0,w19,w25
 sub w1,w20,w23
 add w1,w1,w25
 add w2,w25,w25,lsr #1
 add w2,w2,#1
 mov w3,#1
 color w4,0x24804d
 bl rect
 sub w0,w19,w25
 sub w1,w20,w23
 add w1,w1,w25
 lsr w2,w25,#1
 add w2,w2,#1
 mov w3,#1
 color w4,0x52af50
 cmp w22,#2
 b.ne 4f
 color w4,0x79bf4b
4:
 bl rect
 add w25,w25,#1
 cmp w25,w23
 b.le 3b
 sub w20,w20,w23,lsr #1
 sub w20,w20,#2
 sub w23,w23,#2
 subs w24,w24,#1
 b.gt 2b
 b LtreeDone
Lbush:
 oval 0,-4,11,6,0x2e663e
 oval 5,-6,7,5,0x478e36
 oval -5,-6,7,6,0x6daa32
 oval 1,-10,6,5,0x86bb3a
 box -7,-10,3,2,0xfada54
 box -2,-13,3,2,0xff8370
 box 4,-9,2,2,0xffec8f
 box 0,-5,2,2,0xff9580
LtreeDone:
 restore

.globl landmark
landmark:
 cmp w0,#11
 b.lo 11f
 b attraction
11:
 save
 cmp w0,#10
 b.ne 10f
 box -3,-3,7,4,0x333146
 box -1,-25,3,23,0x30384a
 box -1,-23,1,20,0x8f8872
 box -4,-28,9,8,0x45354a
 box -3,-28,7,6,0xffcc46
 box -2,-28,4,5,0xfff7a7
 box -5,-30,11,2,0x263548
 box -3,-32,7,2,0x2c4755
 box 0,-34,2,2,0xffbc50
 restore
10:
 cmp w0,#4
 b.eq Lwheel
 cmp w0,#5
 b.eq Lgate
 cmp w0,#6
 b.eq Lstall
 cmp w0,#7
 b.eq Lstation
 cmp w0,#8
 b.ne 1f
 wire 0,-9,24,3,0x68402b
 wire 0,-10,24,2,0xffda8c
 wire 0,-4,24,8,0x7e4e2e
 wire 0,-5,24,7,0xffd079
 b 2f
1:
 wire 0,-9,-24,3,0x68402b
 wire 0,-10,-24,2,0xffda8c
 wire 0,-4,-24,8,0x7e4e2e
 wire 0,-5,-24,7,0xffd079
2:
 box -2,-12,5,13,0x6a4536
 box -1,-12,2,11,0xc48b54
 box -2,-13,5,2,0xffe19b
 restore
Lstation:
 bl kiosk
 restore
Lstall:
 oval 2,0,20,5,0x54863f
 box -14,-26,30,26,0x553543
 box -13,-23,25,21,0xc35743
 box -12,-21,24,13,0x263d50
 box -11,-19,2,10,0x43788a
 label -10,-17,kioskName,0xffec99
 box -16,-9,33,3,0x723e3a
 box -16,-10,33,2,0xffdc89
 add w20,w20,#5
 bl canopy
 wire 0,-38,-2,-50,0x603a39
 oval -3,-54,5,7,0xaa3d45
 oval -3,-55,5,6,0xff5150
 box -5,-59,2,2,0xffbb8c
 restore
Lgate:
 oval 2,0,46,7,0x72893e
 mov w21,#2
 sub w19,w19,#34
1:
 box -7,-35,16,36,0x633341
 box -6,-36,12,35,0xd35e40
 box -5,-35,4,34,0xf6a954
 box -8,-7,17,6,0x8c4b3d
 box -8,-8,17,2,0xffd979
 box -10,-39,21,6,0x3b3852
 box -10,-40,21,3,0x488e94
 box -8,-44,17,5,0x276676
 box -5,-48,11,5,0x3c96a0
 box -2,-51,5,4,0xffcd4f
 box 0,-66,2,16,0x583b3b
 box 2,-65,10,7,0xf7483e
 box 11,-64,5,5,0xb93741
 add w19,w19,#68
 subs w21,w21,#1
 b.gt 1b
 sub w19,w19,#102
 box -34,-39,69,15,0x702f3c
 box -33,-42,67,16,0xffcd53
 box -31,-40,63,12,0x9f3540
 label -26,-38,gateTitle,0xfff2bb
 box -16,-46,33,4,0xd84b3b
 box -9,-49,19,4,0xffb843
 box -4,-53,9,5,0xffed77
 box -1,-56,3,10,0xffed77
 restore
Lwheel:
 oval 2,-1,59,11,0x508139
 wire -42,0,0,-83,0x213954
 wire -38,0,0,-82,0x213954
 wire 42,0,0,-83,0x213954
 wire 38,0,0,-82,0x213954
 wire -40,0,0,-83,0xffedbb
 wire 40,0,0,-83,0xffedbb
 box -48,-6,96,8,0x3e3742
 box -48,-7,96,5,0xf96a45
 box -47,-8,94,2,0xffdf71
 sub w20,w20,#81
 // Q12 incremental rotation. A gondola advances exactly one spoke per cycle.
 mov w21,#4096
 mov w22,#0
 mov w23,#0
 ldr w24,[x28,#TICK]
 ubfx w24,w24,#3,#4
 mov w25,#0
 mov w26,#0
Lspin:
 asr w6,w21,#6
 sub w6,w6,w6,asr #3
 add w6,w19,w6
 add w7,w20,w22,asr #6
 cbz w23,1f
 mov w0,w25
 mov w1,w26
 mov w2,w6
 mov w3,w7
 color w4,0x5e354c
 bl line
 mov w0,w25
 sub w1,w26,#1
 sub w2,w21,w21,asr #3
 add w2,w19,w2,asr #6
 add w3,w20,w22,asr #6
 sub w3,w3,#1
 color w4,0xffecae
 bl line
1:
 sub w25,w21,w21,asr #3
 add w25,w19,w25,asr #6
 add w26,w20,w22,asr #6
 sub w6,w23,w24
 tst w6,#15
 b.ne 2f
 mov w0,w19
 mov w1,w20
 mov w2,w25
 mov w3,w26
 color w4,0xfff0c9
 bl line
2:
 mov w6,#100
 mul w7,w22,w6
 mul w8,w21,w6
 sub w21,w21,w21,asr #12
 sub w21,w21,w7,asr #12
 sub w22,w22,w22,asr #12
 add w22,w22,w8,asr #12
 add w23,w23,#1
 cmp w23,#258
 b.lt Lspin
 // Cabins pass in front of the rim.
 mov w21,#4096
 mov w22,#0
 mov w23,#0
 mov w25,w19
 mov w26,w20
3:
 sub w6,w23,w24
 tst w6,#15
 b.ne 5f
 sub w19,w21,w21,asr #3
 add w19,w25,w19,asr #6
 add w20,w26,w22,asr #6
 box -6,-2,13,12,0x433348
 box -5,-1,11,6,0xa6e5e0
 box 0,-1,1,6,0x393349
 box -7,-3,15,3,0xffd35b
 tbnz w23,#4,4f
 box -5,5,11,4,0xf14b49
 b 5f
4:
 box -5,5,11,4,0x21a8bd
5:
 mov w6,#100
 mul w7,w22,w6
 mul w8,w21,w6
 sub w21,w21,w21,asr #12
 sub w21,w21,w7,asr #12
 sub w22,w22,w22,asr #12
 add w22,w22,w8,asr #12
 add w23,w23,#1
 cmp w23,#256
 b.lt 3b
 mov w19,w25
 mov w20,w26
 oval 0,0,12,12,0x48364b
 oval 0,0,10,10,0xe74a48
 oval -1,-1,7,7,0xffcc54
 oval -1,-1,3,3,0xfff3b3
 restore
canopy:
 save
 box -19,-34,39,9,0x76353f
 box -14,-41,29,9,0xe44a42
 box -16,-38,33,6,0xff6550
 box -18,-35,37,6,0xff5445
 box -19,-31,39,4,0xd93640
 box -12,-40,5,13,0xfff0b5
 box -2,-40,5,13,0xfff0b5
 box 8,-40,5,13,0xfff0b5
 box -14,-42,29,2,0xffc76e
 restore
