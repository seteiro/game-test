.include "shared.s"
.zerofill __DATA,__bss,levels,2304,4
.zerofill __DATA,__bss,water,2304,4
.globl levels,water
.const
// Circular height stamps in world space. Radius squared and rise in pixels.
hills:
.byte 1,3,19,18, 1,2,7,34, 8,0,9,19, 14,1,16,18, 14,0,7,35
.byte 22,13,14,18, 23,13,6,37, 17,21,14,18, 17,22,7,35
.byte 1,16,6,16, 5,11,6,13, 6,12,1,22, 10,6,3,12
.byte 3,23,8,24, 0,8,4,18, 22,22,9,27,255
lakes:
.byte 11,9,12,1, 5,20,12,1, 22,6,12,1, 14,18,4,1, 255
.text
.p2align 2
.globl terrain_init
terrain_init:
 save
 mov w19,#0
 mov w20,#24
1:
 udiv w21,w19,w20
 msub w22,w21,w20,w19
 adrL x0,hills
 bl stamp
 adrL x1,levels
 str w2,[x1,x19,lsl #2]
 adrL x0,lakes
 bl stamp
 adrL x1,water
 str w2,[x1,x19,lsl #2]
 cbz w2,2f
 adrL x1,levels
 str wzr,[x1,x19,lsl #2]
2:
 add w19,w19,#1
 cmp w19,#576
 b.lo 1b
 restore
stamp:
 mov w2,#0
1:
 ldrb w3,[x0],#1
 cmp w3,#255
 b.eq 2f
 ldrb w4,[x0],#1
 ldrb w5,[x0],#1
 ldrb w6,[x0],#1
 sub w3,w22,w3
 sub w4,w21,w4
 mul w3,w3,w3
 madd w3,w4,w4,w3
 cmp w3,w5
 csel w2,w6,w2,ls
 b 1b
2: ret

// Walk diagonals in camera space. A face is occluded by the next, nearer
// diamond, so only the actual difference in the two heights stays visible.
.globl landscape
landscape:
 save
 mov w21,#-18
1:
 mov w22,#-34
 and w6,w21,#1
 add w22,w22,w6
2:
 add w6,w21,w22
 sub w7,w21,w22
 asr w6,w6,#1
 asr w7,w7,#1
 flatproject w19,w20,w6,w7
 add w8,w19,#45
 cmp w8,#1050
 b.hi 4f
 cmp w20,#20
 b.lt 4f
 cmp w20,#612
 b.gt 4f
 ldr w12,[x28,#ANGLE]
 neg w12,w12
 rotatePair w23,w24,w6,w7,w12
 bl plot
4:
 add w22,w22,#2
 cmp w22,#34
 b.le 2b
 add w21,w21,#1
 cmp w21,#62
 b.le 1b
 restore

// w23,w24 are world coordinates, w25 is a deterministic pattern seed.
plot:
 save
 add w0,w24,#15
 add w0,w23,w0,lsl #6
 bl hash
 mov w25,w0
 mov w26,#0
 cmp w23,#24
 b.hs Lforest
 cmp w24,#24
 b.hs Lforest
 mov w6,#24
 madd w6,w24,w6,w23
 adrL x7,map
 ldr w26,[x7,x6,lsl #2]
 adrL x7,water
 ldr w8,[x7,x6,lsl #2]
 cbz w8,1f
 bl lake
 cmp w26,#1
 b.ne Ldone
 bl pier
 b Ldone
1:
 adrL x7,levels
 ldr w6,[x7,x6,lsl #2]
 cbz w6,Lgreen
 bl cliff
 sub w20,w20,w6
 b Lgreen
Lforest:
 // Continue the highland beyond the playable boundary.
 mov w6,#14
 bl cliff
 sub w20,w20,#14
Lgreen:
 eor w0,w23,w24
 and w0,w0,#1
 and w1,w25,#2
 add w0,w0,w1
 adrL x1,grass
 ldr w4,[x1,x0,lsl #2]
 at 0,0
 bl tile
 wire -23,-1,-1,10,0x6caa42
 wire 0,11,21,0,0x649d40
 cmp w26,#1
 b.ne 2f
 bl paving
 b Ldone
2:
 box -10,-2,3,1,0x60983f
 box -6,0,2,1,0xb1cf61
 box 7,4,1,2,0x69a647
 box 9,3,2,1,0x699d42
 tst w25,#24
 b.ne 3f
 box 7,-3,2,2,0xf9cc39
 box 3,-4,2,1,0xfffac3
 box 9,-5,2,1,0x6ba547
3:
 cmp w26,#3
 b.eq Ldone
 cmp w26,#2
 b.eq Ltree
 cmp w23,#24
 b.hs Lgrove
 cmp w24,#24
 b.hs Lgrove
 // Clear the boardwalk, railway and sight lines around the rides.
 cmp w23,#4
 b.eq Ldone
 cmp w24,#5
 b.eq Ldone
 cmp w23,#17
 b.eq Ldone
 cmp w24,#14
 b.eq Ldone
 sub w6,w23,#9
 cmp w6,#5
 b.hs 5f
 cmp w24,#19
 b.hs Ldone
5:
 cmp w23,#2
 b.lt Lgrove
 cmp w24,#2
 b.lt Lgrove
 cmp w23,#20
 b.gt Lgrove
 cmp w24,#18
 b.gt Lgrove
 and w6,w25,#15
 cmp w6,#3
 b.hs Ldone
 b Ltree
Lgrove:
 and w6,w25,#7
 cmp w6,#4
 b.hs Ldone
 ubfx w6,w25,#8,#4
 add w19,w19,w6
 sub w19,w19,#7
Ltree:
 oval 5,1,13,4,0x578b3e
 oval 2,0,8,3,0x35733a
 mov w0,w20
 mov w1,w19
 mov w2,w20
 mov w3,#0
 mov w4,w25
 bl queue
Ldone: restore

// Parallel bands of sediment on two differently lit cut faces.
cliff:
 save
 mov w21,w6
 mov w22,#0
1:
 wire -23,0,0,11,0xa5663b
 wire 0,11,23,0,0x785037
 tbz w22,#2,2f
 wire -23,0,0,11,0xc9874d
 wire 0,11,23,0,0x955635
2:
 tst w22,#3
 b.ne 3f
 box -12,5,4,1,0xe9ab61
 box 7,6,3,1,0x68412f
 box -18,1,3,1,0x8a4d2e
3:
 sub w20,w20,#1
 add w22,w22,#1
 cmp w22,w21
 b.lo 1b
 wire -23,1,0,12,0x395f2d
 wire 0,12,23,1,0x355c2f
 wire -22,2,0,13,0x63913e
 wire 0,13,22,2,0x466e30
 mov w6,w21
 restore

lake:
 save
 at 0,0
 color w4,0x269db5
 tbnz w25,#1,1f
 color w4,0x2aa9ba
1:
 bl tile
 ldr w6,[x28,#TICK]
 add w6,w6,w25
 ubfx w7,w6,#3,#4
 add w19,w19,w7
 sub w19,w19,#8
 box -8,0,13,1,0x64d9d9
 box 1,-4,6,1,0x4bcad1
 box -1,3,5,1,0x80dfd8
 cmp w26,#1
 b.eq 3f
 and w6,w25,#7
 cbnz w6,3f
 oval -2,0,6,3,0x17696f
 oval -2,-1,6,2,0x81c342
 oval 5,-5,4,2,0x69b44a
 box -3,-4,4,2,0xff82b3
 box -2,-5,2,2,0xffe499
3: restore

pier:
 save
 at 0,0
 color w4,0x644439
 bl tile
 at 0,-3
 color w4,0xb77a48
 bl tile
 wire -20,-4,0,6,0xffc777
 wire -17,-6,4,4,0xf4ae63
 wire -13,-8,8,2,0xeab161
 wire -9,-10,12,0,0xffc478
 wire -5,-12,16,-2,0xf0b768
 wire 0,-13,19,-4,0xffcb72
 box -19,-11,5,15,0x653e2f
 box -18,-10,2,13,0xb17a4d
 box -20,-12,7,3,0xffcf86
 box 14,-10,5,15,0x5f3c34
 box 15,-9,2,13,0xa57045
 box 13,-11,7,3,0xffd88a
 restore
