.include "shared.s"
.const
plusCash: .asciz "+$"
.text
.p2align 2
.globl cast_ride
cast_ride:
 save
 ldr w21,[x28,#COUNT]
 cbz w21,Lexit
 adrL x22,samples
 mov w23,#0
1:
 add x6,x22,x23,lsl #7
 ldp w1,w2,[x6,#64]
 ldr w0,[x6,#72]
 mov w3,#2
 mov w4,w23
 bl queue
 add w23,w23,#1
 cmp w23,w21
 b.lt 1b
 ldr w0,[x28,#AIR]
 cbnz w0,Lexit
 ldr w0,[x28,#POS]
 cbz w0,Lexit
 cmp w21,#3
 b.lt Lexit
 lsl w21,w21,#3
 mov w25,#0
LcastTrain:
 mov w23,#0
 add x26,x28,#POS
 cbz w25,8f
 add x26,x28,#POS2
8:
 ldr s0,[x26]
 fcvtzu w24,s0
2:
 cmp w24,#0
 b.ge 3f
 ldr w0,[x28,#CLOSED]
 cbz w0,Lexit
 add w24,w24,w21
3:
 add x6,x22,x24,lsl #4
 ldp w1,w2,[x6]
 ldr w0,[x6,#8]
 add w0,w0,#15
 // Interpolate the axle between samples with the fractional part of POS.
 ldr s0,[x26]
 frintm s1,s0
 fsub s0,s0,s1
 ldp w7,w8,[x6,#16]
 sub w7,w7,w1
 sub w8,w8,w2
 scvtf s1,w7
 scvtf s2,w8
 fmul s1,s1,s0
 fmul s2,s2,s0
 fcvtns w7,s1
 fcvtns w8,s2
 add w1,w1,w7
 add w2,w2,w8
 mov w3,#3
 orr w4,w23,w24,lsl #8
 orr w4,w4,w25,lsl #7
 bl queue
 sub w24,w24,#5
 add w23,w23,#1
 cmp w23,#5
 b.lt 2b
 ldr w0,[x28,#SECOND]
 add w25,w25,#1
 cmp w25,w0
 b.le LcastTrain
Lexit: restore

// Draw a section between sample indices 0,4 or 4,8.
.macro segment dx,dy,col
 offset w0,w23,\dx
 offset w1,w24,\dy
 offset w2,w25,\dx
 offset w3,w26,\dy
 color w4,\col
 bl line
.endm
.globl rail
rail:
 save
 adrL x21,samples
 add x21,x21,x1,lsl #7
 ldr w22,[x21,#72]
 sub w23,w22,w20
 cmp w23,#9
 b.le Ldeck
 cbz w1,10f
 bl truss
10:
 // Steel columns on stone footings with alternating cross braces.
 sub w24,w22,#3
 box -8,0,17,3,0x513340
 mov w25,#-6
1:
 add w0,w19,w25
 mov w1,w20
 mov w2,#4
 mov w3,w23
 color w4,0x3c4047
 bl rect
 add w0,w19,w25
 add w0,w0,#1
 mov w1,w20
 mov w2,#2
 mov w3,w23
 color w4,0xbec2aa
 ldr w6,[x28,#MODE]
 cbnz w6,11f
 color w4,0xd59c64
11:
 bl rect
 add w0,w19,w25
 sub w0,w0,#2
 sub w1,w22,#3
 mov w2,#8
 mov w3,#4
 color w4,0x605150
 bl rect
 add w0,w19,w25
 sub w0,w0,#1
 sub w1,w22,#4
 mov w2,#6
 mov w3,#2
 color w4,0xead8ae
 bl rect
 add w25,w25,#10
 cmp w25,#5
 b.lt 1b
2:
 sub w24,w24,#15
 cmp w24,w20
 b.lt Lrails
 mov w26,w20
 mov w20,w24
 wire -5,0,5,15,0x554547
 wire -4,0,6,15,0x8f7662
 wire 5,0,-5,15,0x735843
 wire 4,0,-6,15,0xf3c382
 box -6,-1,13,2,0x584648
 box -6,-1,13,1,0xe9b773
 mov w20,w26
 b 2b
Ldeck:
 ldr w6,[x21,#76]
 cbnz w6,Lrails
 box -14,-2,30,12,0x694338
 box -14,-3,30,10,0xffce69
 wire -14,6,15,-7,0x825039
 wire -14,7,15,-6,0x825039
Lrails:
 mov w22,#0
3:
 ldp w23,w24,[x21]
 ldp w25,w26,[x21,#32]
 // The two visible railheads are separated vertically in projection.
 segment 0,3,0x462d3c
 segment 0,2,0x522e36
 segment 0,1,0x8f2d38
 segment 0,0,0xb33735
 segment 0,-1,0xf45437
 segment 0,-2,0x643039
 segment 0,-3,0xa53237
 segment 0,-4,0xff5c37
 segment 0,-5,0xffc261
 segment 0,1,0xff693b
 segment 0,0,0xffd06e
 mov w0,w23
 sub w1,w24,#5
 mov w2,w23
 add w3,w24,#1
 color w4,0x913338
 bl line
 mov w0,w23
 sub w1,w24,#4
 sub w2,w23,#3
 mov w3,w24
 color w4,0xffac53
 bl line
 ldr w6,[x21,#12]
 cmp w6,#2
 b.ne 4f
 segment 0,-2,0x323743
 segment 0,-3,0x472e36
 mov w0,w23
 sub w1,w24,#3
 ldr w6,[x28,#TICK]
 ubfx w6,w6,#2,#1
 add w0,w0,w6
 sub w1,w1,w6
 mov w2,#3
 mov w3,#2
 color w4,0xffeb9c
 bl rect
4:
 ldr w6,[x21,#12]
 cmp w6,#6
 b.ne 5f
 segment 0,-2,0x00e4ff
5:
 ldr w6,[x21,#12]
 cmp w6,#7
 b.ne 6f
 segment 0,-2,0x363541
6:
 add x21,x21,#32
 add w22,w22,#1
 cmp w22,#4
 b.lt 3b
 restore

// Tie adjacent bents together, starting above the footing and ending below
// the lower railhead. The rear towers are already sorted by terrain depth.
truss:
 save
 ldur w23,[x21,#-64]
 ldur w24,[x21,#-56]
 ldur w25,[x21,#-60]
 sub w6,w19,w23
 cmp w6,#0
 cneg w6,w6,lt
 cmp w6,#17
 b.lt 9f
 sub w6,w24,w25
 sub w7,w22,w20
 cmp w6,w7
 csel w25,w6,w7,lt
 mov w26,#5
1:
 add w6,w26,#19
 cmp w6,w25
 b.ge 9f
 mov w0,w19
 sub w1,w22,w26
 mov w2,w23
 sub w3,w24,w26
 color w4,0x5b4339
 bl line
 mov w0,w19
 sub w1,w22,w26
 mov w2,w23
 sub w3,w24,w26
 sub w3,w3,#15
 color w4,0x694939
 bl line
 mov w0,w19
 sub w1,w22,w26
 sub w1,w1,#15
 mov w2,w23
 sub w3,w24,w26
 color w4,0xc7854a
 ldr w6,[x28,#MODE]
 cbz w6,2f
 color w4,0x7d9092
2:
 bl line
 add w26,w26,#15
 b 1b
9: restore

.globl car
car:
 save
 and w21,w1,#127
 ubfx w26,w1,#7,#1
 lsr w6,w1,#8
 adrL x7,samples
 add x7,x7,x6,lsl #4
 ldp w8,w9,[x7]
 ldp w10,w11,[x7,#16]
 sub w10,w10,w8
 sub w11,w11,w9
 cmp w10,#0
 cneg w22,w11,lt
 lsl w22,w22,#1
 mov w23,#-6
 // Side panels follow the pitch of each car.
1:
 mov w6,#6
 mul w7,w22,w23
 sdiv w7,w7,w6
 add w0,w19,w23
 add w1,w20,w7
 sub w1,w1,#14
 mov w2,#2
 mov w3,#13
 color w4,0x222441
 bl rect
 add w23,w23,#1
 cmp w23,#7
 b.le 1b
 mov w23,#-4
 mov w24,w19
 mov w25,w20
2:
 add w19,w24,w23
 cmp w23,#0
 cneg w6,w22,lt
 add w20,w25,w6,asr #1
 box -2,-3,5,3,0x252638
 box -1,-2,2,1,0xd1d6c6
 ldr w6,[x28,#SEATS]
 cbz w26,20f
 ldr w6,[x28,#SEATS2]
20:
 lsl w7,w21,#1
 cmp w23,#0
 cinc w7,w7,gt
 cmp w7,w6
 b.hs 4f
 box -3,-17,7,5,0xad3756
 box -2,-21,5,6,0xffc57a
 box -3,-22,6,3,0x53273f
 tbz w21,#0,3f
 box -3,-22,6,3,0xa74b23
 box -2,-22,4,1,0xffdb4f
3:
 box 1,-18,1,1,0x432332
 ldr w6,[x28,#SPEED]
 cmp w6,#40
 b.lt 4f
 wire -2,-14,-4,-22,0xffca89
 wire 2,-14,4,-22,0xffca89
 box -5,-23,2,2,0xffe290
4:
 add w23,w23,#8
 cmp w23,#4
 b.le 2b
 mov w19,w24
 mov w20,w25
 mov w23,#-5
5:
 mov w6,#6
 mul w7,w22,w23
 sdiv w7,w7,w6
 add w20,w25,w7
 add w19,w24,w23
 box 0,-14,2,10,0x12639c
 box 0,-13,2,6,0x11cede
 cbz w26,50f
 box 0,-14,2,10,0xa03555
 box 0,-13,2,6,0xff5475
50:
 tbz w21,#1,51f
 box 0,-14,2,10,0x382676
 box 0,-13,2,6,0x6775ef
51:
 cbnz w21,52f
 box 0,-14,2,10,0xd65321
 box 0,-13,2,6,0xffb72c
52:
 box 0,-13,2,2,0xf6ffd4
 box 0,-6,2,1,0xffd63d
 cmp w23,#-5
 b.ne 6f
 box 0,-14,1,10,0x28304a
6:
 add w23,w23,#1
 cmp w23,#6
 b.le 5b
 mov w19,w24
 mov w20,w25
 box -1,-10,3,3,0x252947
 box 0,-10,2,2,0xffef64
 restore

.globl effects
effects:
 save
 bl release_balloons
 ldr w21,[x28,#COIN]
 cbz w21,1f
 ldp w6,w7,[x28,#SX]
 project w19,w20,w6,w7
 add w20,w20,w21,asr #1
 sub w20,w20,#84
 add w19,w19,#64
 box -29,-3,55,20,0x165147
 label -25,0,plusCash,0xffe459,2
 num -1,0,PRICE,0xfff38b,2
1:
 ldr w21,[x28,#AIR]
 cbz w21,Lend
 ldp w19,w20,[x28,#FX]
 cmp w21,#28
 b.ge Lboom
 mov w22,#0
2:
 mov w1,w22
 bl car
 ldr w6,[x28,#DX]
 sub w19,w19,w6,lsl #2
 add w20,w20,#3
 add w22,w22,#1
 cmp w22,#5
 b.lo 2b
 b Lend
Lboom:
 sub w21,w21,#28
 cmp w21,#96
 b.hs Lend
 mov w22,w19
 mov w23,w20
 mov w24,#104
3:
 mov w0,w24
 bl hash
 mov w25,w0
 and w6,w0,#31
 sub w6,w6,#16
 ubfx w7,w0,#8,#5
 sub w7,w7,#23
 add w8,w21,#5
 mul w6,w6,w8
 mul w7,w7,w8
 add w19,w22,w6,asr #2
 add w20,w23,w7,asr #2
 mul w8,w21,w21
 add w20,w20,w8,lsr #4
 cmp w24,#30
 b.lo 4f
 box -2,-2,5,5,0xcd3b30
 box -1,-2,3,3,0xffda32
 b 6f
4:
 sub w19,w19,w6,asr #3
 sub w20,w20,w7,asr #3
 sub w20,w20,w8,lsr #4
 cmp w21,#34
 b.hi 5f
 oval 0,0,17,16,0x992e3e
 oval 0,-2,15,15,0xf54919
 oval -1,-3,11,11,0xff9c16
 oval -2,-4,8,7,0xffed57
 oval -3,-5,4,4,0xfffbc9
 b 6f
5:
 oval 0,0,12,11,0x4c4852
 oval -1,-2,10,9,0x847578
6:
 subs w24,w24,#1
 b.gt 3b
Lend: restore
