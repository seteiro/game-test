// Sine-windowed MDCT. Row n holds the basis values of bins 0..223.
// One orthogonal block every 256 samples. Highest active bin is 9.63 kHz.
.const
.p2align 3
omega: .double 0.01227184630308513
.zerofill __DATA,__bss,basis,458752,6
.text
.p2align 2
makeBasis:
 enter
 A x19,basis
 mov w20,#0
 sub sp,sp,#32
 A x0,omega
 ldr d0,[x0]
 str d0,[sp]
1:
 scvtf d1,w20
 fmov d2,#0.5
 fadd d1,d1,d2
 ldr d0,[sp]
 fmul d1,d1,d0
 fmul d0,d1,d2
 mov w0,#128
 scvtf d3,w0
 ldr d4,[sp]
 fmadd d1,d3,d4,d1
 str d1,[sp,#8]
 bl _sin
 str d0,[sp,#16]
 mov w21,#0
2:
 scvtf d0,w21
 fmov d1,#0.5
 fadd d0,d0,d1
 ldr d1,[sp,#8]
 fmul d0,d0,d1
 bl _cos
 ldr d1,[sp,#16]
 fmul d0,d0,d1
 fcvt s0,d0
 str s0,[x19],#4
 add w21,w21,#1
 cmp w21,#224
 b.lo 2b
 add w20,w20,#1
 cmp w20,#512
 b.lo 1b
 add sp,sp,#32
 leave
