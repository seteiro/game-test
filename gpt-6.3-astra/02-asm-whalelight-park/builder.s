// The brass pilot follows the active endpoint, not a prerecorded path.
// Separate crews share the same little tug design.
builder:
 enter
 get w26,TIME
 cmp w26,#42
 b.lt 9f
 cmp w26,#1120
 b.ge 9f
 cmp w26,#312
 b.ge 2f
 sub w8,w26,#42
 mov w9,#10
 udiv w10,w8,w9
 msub w11,w10,w9,w8
 A x12,edges
 add x12,x12,x10,lsl #1
 ldrb w0,[x12]
 ldrb w1,[x12,#1]
 A x12,nodes
 add x0,x12,x0,lsl #2
 add x1,x12,x1,lsl #2
 ldrsh w2,[x0]
 ldrsh w3,[x0,#2]
 ldrsh w4,[x1]
 ldrsh w5,[x1,#2]
 sub w4,w4,w2
 sub w5,w5,w3
 mul w4,w4,w11
 mul w5,w5,w11
 sdiv w4,w4,w9
 sdiv w5,w5,w9
 add w0,w2,w4
 add w1,w3,w5
 mov w2,#10
 b 7f
2:
 cmp w26,#432
 b.ge 3f
 sub w8,w26,#312
 lsl w8,w8,#3
 sine w0,w8,302,768
 sine w1,w8,262,512
 mov w2,#33
 b 7f
3:
 cmp w26,#580
 b.ge 4f
 mov w19,#-214
 mov w20,#-146
 subs w22,w26,#454
 csel w22,w22,wzr,ge
 lsl w22,w22,#3
 rim w22,79,25,83
 b 7f
4:
 cmp w26,#664
 b.ge 5f
 mov w0,#0
 mov w1,#-253
 sub w2,w26,#580
 lsl w2,w2,#1
 b 7f
5:
 cmp w26,#864
 b.ge 6f
 sub w8,w26,#684
 mov w10,#-174
 mov w11,#121
 mov w2,#60
 mov w12,#58
 cmp w26,#760
 b.lt 51f
 sub w8,w26,#780
 mov w10,#177
 mov w11,#130
 mov w2,#86
 mov w12,#34
51:
 cmp w8,#0
 csel w8,w8,wzr,gt
 lsl w8,w8,#4
 sinr w0,w8,w12
 sinr w1,w8,w12,256
 add w0,w0,w10
 add w1,w1,w11
 b 7f
6:
 A x8,rail
 sub w9,w26,#864
 add w9,w9,w9,lsl #1
 lsr w9,w9,#1
 add x8,x8,x9,lsl #5
 ldp w0,w1,[x8]
 ldr w2,[x8,#8]
7:
 anchor
 add w21,w21,#16
 mov w23,w20
 lsl w22,w26,#4
 sine w24,w22,3
 add w20,w20,w24
 sub w20,w20,#27
 cmp w20,#17
 b.ge 71f
 mov w20,#17
71:
 // Welding beam, rivet sparks, fins, eye and propeller
 mov w0,w19
 mov w1,w23
 mov w2,w21
 mov w3,w19
 add w4,w20,#6
 mov w5,w21
 I w6,ICE
 mov w7,#0
 bl stroke
 mov w25,w20
 mov w20,w23
 O 0,0,3,3,IVORY
 tst w26,#2
 b.ne 72f
 L -4,-3,-7,-6,LEMON
 L 5,0,8,-2,LEMON
 O 3,4,1,1,HONEY
 b 73f
72:
 L 3,-2,7,-5,IVORY
 L -3,2,-8,4,HONEY
73:
 mov w20,w25
 O 0,0,13,8,INK
 L -11,0,-17,-4,INK,2
 L -11,0,-17,3,INK,2
 L -11,0,-17,-4,HONEY
 L -11,0,-17,3,HONEY
 O 0,0,11,7,HONEY
 O 1,3,10,4,SUNSET
 O 3,-1,8,5,INK
 O 5,-1,4,3,MINT
 O 6,-2,1,1,IVORY
 R -6,-4,2,1,MILK
 R 0,-9,1,2,INK
 tst w26,#2
 b.eq 74f
 R 0,-11,12,0,FOAM
 b 75f
74:
 R 0,-11,5,0,FOAM
75:
 O 0,-11,2,1,CORAL
9: leave
