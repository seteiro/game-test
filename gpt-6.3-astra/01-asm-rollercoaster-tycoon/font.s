.include "shared.s"
.const
// Five columns by seven rows. ASCII space through Z.
letters:
.byte 0,0,0,0,0,0,0
.byte 4,4,4,4,4,0,4
.byte 10,10,0,0,0,0,0
.byte 10,31,10,10,31,10,0
.byte 4,15,20,14,5,30,4
.byte 25,25,2,4,8,19,19
.byte 12,18,20,8,21,18,13
.byte 4,4,8,0,0,0,0
.byte 2,4,8,8,8,4,2
.byte 8,4,2,2,2,4,8
.byte 0,21,14,31,14,21,0
.byte 0,4,4,31,4,4,0
.byte 0,0,0,0,0,4,8
.byte 0,0,0,31,0,0,0
.byte 0,0,0,0,0,6,6
.byte 1,1,2,4,8,16,16
.byte 14,17,19,21,25,17,14  // 0
.byte 4,12,4,4,4,4,14
.byte 14,17,1,6,8,16,31
.byte 30,1,1,14,1,1,30
.byte 2,6,10,18,31,2,2
.byte 31,16,16,30,1,1,30
.byte 6,8,16,30,17,17,14
.byte 31,1,2,4,8,8,8
.byte 14,17,17,14,17,17,14
.byte 14,17,17,15,1,2,12
.byte 0,6,6,0,6,6,0
.byte 0,6,6,0,6,6,4
.byte 2,4,8,16,8,4,2
.byte 0,0,31,0,31,0,0
.byte 8,4,2,1,2,4,8
.byte 14,17,1,2,4,0,4
.byte 14,17,23,21,23,16,15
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
.text
.p2align 2
// w0,w1 position, x2 string, w3 colour, w4 integer zoom
.globl print
print:
 save
 mov w19,w0
 mov w20,w1
 mov x21,x2
 mov w22,w3
 mov w23,w4
1:
 ldrb w6,[x21],#1
 cbz w6,6f
 sub w6,w6,#32
 cmp w6,#58
 b.hi 5f
 adrL x24,letters
 mov w7,#7
 madd x24,x6,x7,x24
 mov w25,#0
2:
 mov w26,#0
3:
 ldrb w6,[x24,x25]
 lsl w6,w6,w26
 tbz w6,#4,4f
 madd w0,w26,w23,w19
 madd w1,w25,w23,w20
 mov w2,w23
 mov w3,w23
 mov w4,w22
 bl rect
4:
 add w26,w26,#1
 cmp w26,#5
 b.lo 3b
 add w25,w25,#1
 cmp w25,#7
 b.lo 2b
5:
 mov w7,#6
 madd w19,w23,w7,w19
 b 1b
6: restore
.globl number
number:
 enter
 sub sp,sp,#32
 add x6,sp,#31
 strb wzr,[x6]
 mov w7,#10
1:
 udiv w8,w2,w7
 msub w9,w8,w7,w2
 add w9,w9,#48
 strb w9,[x6,#-1]!
 mov w2,w8
 cbz w5,2f
 mov w5,#0
 mov w9,#46
 strb w9,[x6,#-1]!
 b 1b
2:
 cbnz w2,1b
 mov x2,x6
 bl print
 add sp,sp,#32
 leave
